import { Linking, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Contacts from 'expo-contacts/legacy';
import { Camera } from 'expo-camera';
import { Pedometer } from 'expo-sensors';
import { askLocation, askNotify, locationStatus, notifyStatus, type Perm } from './permissions';

/**
 * Todos os acessos do telemóvel que o MUNTU usa, com o mesmo formato:
 * estado → pedido do sistema → estado. Cada ecrã explica o porquê antes de pedir.
 *  - localizacao: gravar com o GPS, território, mapa à volta.
 *  - movimento: contar passos na corrida (sensor de movimento).
 *  - notificacoes: desafios, convites, lembretes.
 *  - camara: foto de perfil e ler o QR dos convites.
 *  - fotos: escolher a foto de perfil da galeria.
 *  - contactos: ver que amigos já usam o MUNTU (só os números, nada fica guardado).
 */
export type Access = 'localizacao' | 'movimento' | 'notificacoes' | 'camara' | 'fotos' | 'contactos';
export type AccessState = Perm | 'indisponivel';

const norm = (s: string | undefined): AccessState => (s === 'granted' ? 'granted' : s === 'denied' ? 'denied' : 'undetermined');

export async function accessStatus(a: Access): Promise<AccessState> {
  try {
    switch (a) {
      case 'localizacao':
        return await locationStatus();
      case 'notificacoes':
        return await notifyStatus();
      case 'movimento':
        if (!(await Pedometer.isAvailableAsync().catch(() => false))) return 'indisponivel';
        return norm((await Pedometer.getPermissionsAsync()).status);
      case 'camara':
        if (Platform.OS === 'web') return 'undetermined';
        return norm((await Camera.getCameraPermissionsAsync()).status);
      case 'fotos':
        if (Platform.OS === 'web') return 'granted';
        return norm((await ImagePicker.getMediaLibraryPermissionsAsync()).status);
      case 'contactos':
        if (!(await Contacts.isAvailableAsync().catch(() => false))) return 'indisponivel';
        return norm((await Contacts.getPermissionsAsync()).status);
    }
  } catch {
    return 'undetermined';
  }
}

export async function askAccess(a: Access): Promise<AccessState> {
  try {
    switch (a) {
      case 'localizacao':
        return await askLocation();
      case 'notificacoes':
        return await askNotify();
      case 'movimento':
        if (!(await Pedometer.isAvailableAsync().catch(() => false))) return 'indisponivel';
        return norm((await Pedometer.requestPermissionsAsync()).status);
      case 'camara':
        return norm((await Camera.requestCameraPermissionsAsync()).status);
      case 'fotos':
        if (Platform.OS === 'web') return 'granted';
        return norm((await ImagePicker.requestMediaLibraryPermissionsAsync()).status);
      case 'contactos':
        if (!(await Contacts.isAvailableAsync().catch(() => false))) return 'indisponivel';
        return norm((await Contacts.requestPermissionsAsync()).status);
    }
  } catch {
    return 'denied';
  }
}

/** Abre as definições da app (quando o sistema já não volta a perguntar). */
export const openSettings = () => (Platform.OS === 'web' ? undefined : Linking.openSettings().catch(() => {}));

/**
 * Foto de perfil: câmara ou galeria, recortada em quadrado e reduzida a 320 px
 * (JPEG ~30 KB) antes de ir para o servidor. Devolve um data URL ou null se cancelou.
 */
export async function pickPhoto(from: 'camara' | 'galeria'): Promise<string | null> {
  const perm = from === 'camara' ? await askAccess('camara') : await askAccess('fotos');
  if (perm === 'denied') throw new Error(from === 'camara' ? 'Sem acesso à câmara. Muda em Definições do telemóvel.' : 'Sem acesso às fotos. Muda em Definições do telemóvel.');
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 };
  const r = from === 'camara' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (r.canceled || !r.assets?.[0]) return null;
  const img = await ImageManipulator.ImageManipulator.manipulate(r.assets[0].uri).resize({ width: 320, height: 320 }).renderAsync();
  const out = await img.saveAsync({ compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true });
  return out.base64 ? `data:image/jpeg;base64,${out.base64}` : null;
}

/** Os números de telefone dos contactos (só os números; o nome não sai do telemóvel). */
export async function contactPhones(): Promise<string[]> {
  const { data } = await Contacts.getContactsAsync({ fields: [Contacts.Fields.PhoneNumbers] });
  const out: string[] = [];
  for (const c of data) for (const p of c.phoneNumbers ?? []) if (p.number) out.push(p.number);
  return out;
}

/** Contactos com nome e número (CP2 · Contactos): números angolanos com 9 dígitos. */
export async function contactList(): Promise<{ nome: string; tel: string }[]> {
  const { data } = await Contacts.getContactsAsync({ fields: [Contacts.Fields.PhoneNumbers, Contacts.Fields.Name] });
  const out: { nome: string; tel: string }[] = [];
  for (const c of data)
    for (const p of c.phoneNumbers ?? []) {
      const t = (p.number ?? '').replace(/\D/g, '').replace(/^244/, '');
      if (/^9\d{8}$/.test(t) && !out.some((x) => x.tel === t)) out.push({ nome: c.name || t, tel: t });
    }
  return out;
}

/**
 * Foto ou vídeo para uma publicação (PF9): a foto é reduzida a 1080 px; o vídeo vai como está
 * (até 12 MB, limite da API). Devolve o data URL e a duração do vídeo, ou null se cancelou.
 */
export async function pickMedia(kind: 'foto' | 'video',source:'gallery'|'camera'='gallery'): Promise<{ dados: string; duracaoS?: number } | null> {
  const perm = source==='camera'?'granted':await askAccess('fotos');
  if (perm === 'denied') throw new Error('Sem acesso às fotos. Muda em Definições do telemóvel.');
  if(source==='camera'&&!(await ImagePicker.requestCameraPermissionsAsync()).granted)throw new Error('Sem acesso à câmara.');
  const options:ImagePicker.ImagePickerOptions={mediaTypes:[kind==='foto'?'images':'videos'],quality:.8,videoMaxDuration:90};
  const r=source==='camera'?await ImagePicker.launchCameraAsync({...options,cameraType:ImagePicker.CameraType.front}):await ImagePicker.launchImageLibraryAsync(options);
  const a = r.canceled ? null : r.assets?.[0];
  if (!a) return null;
  if (kind === 'foto') {
    const img = await ImageManipulator.ImageManipulator.manipulate(a.uri).resize({ width: Math.min(1080, a.width || 1080) }).renderAsync();
    const out = await img.saveAsync({ compress: 0.75, format: ImageManipulator.SaveFormat.JPEG, base64: true });
    return out.base64 ? { dados: `data:image/jpeg;base64,${out.base64}` } : null;
  }
  if ((a.fileSize ?? 0) > 12 * 1_048_576) throw new Error('O vídeo tem mais de 12 MB. Escolhe um mais curto.');
  const duracaoS = a.duration ? Math.round(a.duration / 1000) : undefined;
  if (Platform.OS === 'web') {
    const blob = await (await fetch(a.uri)).blob();
    const dados = await new Promise<string>((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result));
      fr.onerror = () => rej(new Error('Não foi possível ler o vídeo.'));
      fr.readAsDataURL(blob);
    });
    return { dados: dados.replace(/^data:video\/[^;]+/, 'data:video/mp4'), duracaoS };
  }
  const FS = await import('expo-file-system/legacy');
  const b64 = await FS.readAsStringAsync(a.uri, { encoding: FS.EncodingType.Base64 });
  return { dados: `data:${a.mimeType === 'video/quicktime' ? 'video/quicktime' : 'video/mp4'};base64,${b64}`, duracaoS };
}
