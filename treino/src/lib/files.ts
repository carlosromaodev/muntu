import { Platform, Share } from 'react-native';
import { apiUrl, useSession } from './api';
import {DEMO_WORLD} from './demo-config';

/**
 * Descarrega um ficheiro da API (extractos CSV, os meus dados): no navegador guarda-o;
 * no telemóvel abre a partilha do sistema com o conteúdo.
 */
export async function downloadFile(path: string, name: string) {
  if(DEMO_WORLD)throw new Error('Demonstração: nenhum ficheiro real será descarregado.');
  const token = useSession.getState().accessToken;
  const r = await fetch(`${apiUrl()}${path}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  if (!r.ok) throw new Error(`Não foi possível descarregar (${r.status}).`);
  const text = await r.text();
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const url = URL.createObjectURL(new Blob([text], { type: r.headers.get('content-type') ?? 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return;
  }
  await Share.share({ title: name, message: text });
}
