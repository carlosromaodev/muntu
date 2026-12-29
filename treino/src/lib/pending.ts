import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, isRun, useSession } from './api';

// Mantém a chave original e preserva as restantes modalidades no telefone.
import {DEMO_WORLD} from './demo-config';
const KEY = DEMO_WORLD?'muntu-run-demo-por-enviar':'muntu-treinos-por-enviar';
type Run = { id: string; desporto: 'corrida'; inicio: string; distanciaM?: number; pontos: number[][]; ownerId?: string };

const read = async (): Promise<unknown[]> => JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]');
const eligible = (ownerId: string | null) => (a: unknown): a is Run =>
  isRun(a) && typeof (a as Run).id === 'string' && (!(a as Run).ownerId || (a as Run).ownerId === ownerId);

// Serializa só as alterações locais. Uma corrida pode chegar enquanto outra sincroniza.
let writing = Promise.resolve();
function update(change: (items: unknown[]) => unknown[]) {
  const operation = writing.then(async () => {
    const next = change(await read());
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  });
  writing = operation.catch(() => {});
  return operation;
}

export async function queue(a: Run, ownerId = useSession.getState().userId) {
  if (!isRun(a) || !ownerId) throw new Error('É necessária uma conta para guardar a corrida.');
  await update((items) => [...items, { ...a, ownerId }]);
}

export async function pendingList() {
  const runs = (await read()).filter(eligible(useSession.getState().userId));
  return runs.map((a) => ({ id: a.id, desporto: a.desporto, inicio: a.inicio, distanciaM: a.distanciaM ?? 0, pontos: Array.isArray(a.pontos) ? a.pontos.length : 0 }));
}
export async function pendingCount() {
  return (await pendingList()).length;
}

export async function flush(): Promise<number> {
  const ownerId = useSession.getState().userId;
  const mine = eligible(ownerId);
  const batch = (await read()).filter(mine).slice(0, 50);
  if (!batch.length || !ownerId || useSession.getState().userId !== ownerId) return 0;
  const actividades = batch.map(({ ownerId: _, distanciaM: __, ...run }) => run);
  const { resultados } = await api<{ resultados: { id: string; ok: boolean }[] }>('/actividades/lote', { method: 'POST', body: { actividades } });
  const sent = new Set(resultados.filter((r) => r.ok && batch.some((a) => a.id === r.id)).map((r) => r.id));
  if (!sent.size) throw new Error('Não foi possível sincronizar estas corridas. Continuam guardadas no telefone.');
  await update((items) => items.filter((a) => !mine(a) || !sent.has(a.id)));
  return sent.size;
}

/** Resultado do último envio (território, marcas, pontos), para o resumo mostrar. */
export const lastResult: { id: string | null; data: any } = { id: null, data: null };
