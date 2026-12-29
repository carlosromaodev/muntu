import React, { useEffect, useState } from 'react';
import { AppState, Platform, Text, View } from 'react-native';
import { router } from 'expo-router';
import { C } from '../theme';
import { haptic } from '../motion';
import { Btn, Card, Input, Lab, Mini, Note, P, Screen, St, Toggle, Up } from '../ui';
import { useTreino } from '../store';
import { api, apiUrl, guessApiUrl, useSession } from '../lib/api';
import { askNotify, notifyStatus, setDailyReminder } from '../lib/permissions';
import type { Access } from '../lib/access';
import { AccessList } from './conta';
import type { IconName } from '../brand';


/* Acessos do telemóvel: o porquê de cada um e o botão que chama o pedido do sistema. */
const ALL: { a: Access; icon: IconName; t: string; s: string }[] = [
  { a: 'localizacao', icon: 'pin', t: 'Localização', s: 'Gravar corridas, território e o mapa à tua volta' },
  { a: 'movimento', icon: 'motion', t: 'Movimento', s: 'Contar passos durante a corrida' },
  { a: 'notificacoes', icon: 'bell', t: 'Notificações', s: 'Desafios, convites e o teu território' },
  { a: 'camara', icon: 'camera', t: 'Câmara e fotos', s: 'Foto de perfil e códigos QR de convites' },
  { a: 'contactos', icon: 'contacts', t: 'Contactos', s: 'Ver que amigos já usam o MUNTU RUN' },
];
export function PermissoesScreen() {
  const [error,setError]=useState<string|null>(null);
  const [ntf, setNtf] = useState<string>('undetermined');
  const { reminder, setReminder, setPermsSeen, permsSeen } = useTreino();
  useEffect(() => {
    const refresh=()=>notifyStatus().then(setNtf);
    void refresh();const sub=AppState.addEventListener('change',s=>{if(s==='active')void refresh();});return()=>sub.remove();
  }, []);
  const first = !permsSeen;
  const done = () => {
    setPermsSeen(true);
    if (first) router.replace('/inicio');
    else router.back();
  };
  return (
    <Screen back={!first} eyebrow="Perfil" title="Acessos do telemóvel" footer={<Btn label={first ? 'Começar' : 'Feito'} onPress={done} />}>
      <Up>
        <P>Escolhe os acessos que queres dar ao MUNTU RUN. Se já recusaste um pedido, podes alterá-lo nas definições.</P>
      </Up>
      <AccessList items={ALL} />
      <Up delay={360}>
        <Toggle
          title="Lembrete diário às 07:00"
          sub={ntf === 'granted' ? 'Uma notificação por dia, no telemóvel' : 'Precisa das notificações'}
          value={reminder}
          disabled={Platform.OS === 'web'}
          onChange={async (v) => {
            if (v && (await notifyStatus()) !== 'granted') {
              const s = await askNotify();
              setNtf(s);
              if (s !== 'granted') return;
            }
            setError(null);
            try { await setDailyReminder(v); setReminder(v); if(v)haptic('success'); } catch(e){setError((e as Error).message);}
          }}
        />
      </Up>
      {error?<Note tone="r">{error}</Note>:null}
      <Up delay={400}>
        <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12.5, lineHeight: 18, color: C.muted }}>O MUNTU RUN envia os seus próprios avisos e não lê as notificações das outras apps.</Text>
      </Up>
    </Screen>
  );
}

/* Servidor: para onde a app fala (descoberto sozinho; dá para escrever outro). */
export function ServidorScreen() {
  const override = useSession((s) => s.apiOverride);
  const set = useSession((s) => s.set);
  const [val, setVal] = useState(override);
  const [state, setState] = useState<string | null>(null);
  const [checking,setChecking]=useState(false);
  const test = async () => {
    setState('A testar…');setChecking(true);
    try {
      const r = await api<{ estado?: string }>('/saude', { auth: false, timeoutMs: 5000 });
      setState(`Ligado a ${apiUrl()} · ${r?.estado ?? 'ok'}`);
    } catch (e) {
      setState((e as Error).message);
    } finally { setChecking(false); }
  };
  useEffect(() => {
    test();
  }, [override]);
  return (
    <Screen back eyebrow="Perfil · servidor" title="Servidor" footer={<Btn label={checking?"A testar…":"Guardar e testar"} disabled={checking} onPress={()=>{ const url=val.trim(); if(url&&!/^https?:\/\//i.test(url)){setState('Usa um endereço HTTP ou HTTPS válido.');return;} if(url===override){void test();return;}set({apiOverride:url});}}/>}>
      <Up>
        <P>A app fala com a API do MUNTU RUN no teu PC. O Expo identifica o endereço automaticamente. Só precisas de o escrever se usares um túnel ou outro servidor.</P>
      </Up>
      <Up delay={80}>
        <Input label="Endereço da API" value={val} onChangeText={setVal} placeholder={guessApiUrl()} autoCapitalize="none" autoCorrect={false} keyboardType="url" hint={`Vazio = ${guessApiUrl()}`} />
      </Up>
      {state ? <Note tone={state.startsWith('Ligado') ? 'g' : state.startsWith('A testar') ? 'k' : 'r'}>{state}</Note> : null}
      <Up delay={160}>
        <Mini label="Usar endereço automático" onPress={()=>{setVal('');if(override)set({apiOverride:''});else void test();}} />
      </Up>
    </Screen>
  );
}
