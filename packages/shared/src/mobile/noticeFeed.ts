import { useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { create } from 'zustand';
import { useMuntu } from '../store/useMuntu';
import type { Role } from '../data/mobile';
import { demoClient, receives, type NoticesClient, type Notice } from './notices';

export type Inbox = {
  role: Role | null; items: Notice[]; count: number;
  busy: boolean; loaded: boolean; error: string | null; demo: boolean;
};
const blank = (role: Role | null, demo: boolean): Inbox => ({
  role, demo, items: [], count: 0, busy: false, loaded: false, error: null,
});
let source: NoticesClient | null = __DEV__ ? demoClient() : null;
const useFeed = create<Inbox>(() => blank(useMuntu.getState().role, !!source?.demo));
let revision = 0;
let session = 0;
let fetching = false;
let changing = false;

function reset(role: Role | null) {
  ++session;
  ++revision;
  fetching = changing = false;
  useFeed.setState(blank(role, !!source?.demo));
}
useMuntu.subscribe((s, prev) => {
  if (prev.role !== s.role) {
    if (!source?.demo) source = null;
    reset(s.role);
  }
});

// A camada de sessão deve ligar o cliente após autenticar e desligá-lo ao sair.
// O login actual só escolhe um papel de demonstração, sem credenciais da API.
export function bindNotices(client: NoticesClient | null) {
  source = client;
  reset(useMuntu.getState().role);
  void reload();
}
export function noticesFor(role: Role) {
  if (!source || useMuntu.getState().role !== role) throw new Error('Sessão indisponível.');
  return source;
}
export function identity() { return session; }
export const unavailable = 'A central precisa de uma sessão autenticada.';

export async function reload() {
  const role = useMuntu.getState().role;
  if (!role || fetching || changing) return;
  fetching = true;
  const request = ++revision;
  useFeed.setState({ busy: true, error: null });
  try {
    const data = await noticesFor(role).inbox(role);
    if (request !== revision) return;
    if (!data.avisos.every(n => receives(role, n.destino))) throw new Error('Destinatário incorrecto.');
    useFeed.setState({ items: data.avisos, count: data.naoLidos, loaded: true });
  } catch {
    if (request === revision) useFeed.setState({
      items: [], count: 0, loaded: false,
      error: source ? 'Não foi possível carregar os avisos.' : unavailable,
    });
  } finally {
    if (request === revision) {
      fetching = false;
      useFeed.setState({ busy: false });
    }
  }
}

export async function mark(role: Role, id?: string) {
  if (changing || useMuntu.getState().role !== role) return false;
  const request = ++revision;
  fetching = false;
  changing = true;
  useFeed.setState({ busy: true, error: null });
  try {
    const client = noticesFor(role);
    if (id) {
      const updated = await client.read(role, id);
      if (request !== revision) return false;
      if (updated.id !== id || !updated.lidoEm || !receives(role, updated.destino)) throw new Error();
      useFeed.setState(s => ({
        items: s.items.map(n => n.id === id ? updated : n),
        count: Math.max(0, s.count - (s.items.some(n => n.id === id && !n.lidoEm) ? 1 : 0)),
      }));
    } else {
      await client.readAll(role);
    }
  } catch {
    if (request === revision) useFeed.setState({ error: 'Não foi possível guardar a leitura.' });
    return false;
  } finally {
    if (request === revision) {
      changing = false;
      useFeed.setState({ busy: false });
    }
  }
  if (request !== revision) return false;
  await reload();
  return true;
}

export function useInbox(role: Role, refreshOnFocus = true) {
  const state = useFeed();
  useFocusEffect(useCallback(() => {
    if (refreshOnFocus && useMuntu.getState().role === role) void reload();
  }, [refreshOnFocus, role]));
  return state.role === role ? state : blank(null, false);
}
