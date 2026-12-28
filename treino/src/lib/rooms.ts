import { useEffect, useRef } from 'react';
import { api, ApiError } from './api';
import { useApi } from './query';

// A lista inclui também os serviços que dão suporte a grupos e provas.
const ROOM_KINDS = ['corrida-grupo', 'despique-vivo', 'foge', 'gvg', 'evento', 'cobranca', 'proposta', 'desafio-marca', 'sombra-dupla', 'desafio'] as const;
export type RoomKind = (typeof ROOM_KINDS)[number];
export const isRoomKind = (value: string): value is RoomKind => ROOM_KINDS.some((kind) => value === kind);

export type RoomMember = { atletaId: string; nome: string; cor: string; foto: string | null; papel: string; estado: string; equipa: string | null; dados: Record<string, any>; eu: boolean };
export type Room = {
  id: string;
  tipo: RoomKind;
  titulo: string;
  dados: Record<string, any>;
  estado: 'rascunho' | 'aberta' | 'a_decorrer' | 'pausada' | 'terminada' | 'cancelada';
  visibilidade: string;
  grupoId: string | null;
  comeca: string | null;
  criadaEm: string;
  donoId: string;
  gerir: boolean;
  eu: { papel: string; estado: string; equipa: string | null; dados: Record<string, any> } | null;
  membros: RoomMember[];
};
export type RoomSummary = { id: string; tipo: RoomKind; titulo: string; dados: Record<string, any>; estado: string; comeca: string | null; participantes: number; euEstado: string | null; dono: boolean; grupoId: string | null };

export const createRoom = (b: { tipo: RoomKind; titulo: string; dados?: Record<string, unknown>; visibilidade?: 'publica' | 'grupo' | 'convite'; grupoId?: string; comeca?: string; convidados?: string[]; estado?: 'rascunho' | 'aberta' }) => api<Room>('/salas', { method: 'POST', body: b });
export const patchRoom = (id: string, b: { titulo?: string; dados?: Record<string, unknown>; estado?: Room['estado']; comeca?: string | null }) => api<Room>(`/salas/${id}`, { method: 'PATCH', body: b });
export const joinRoom = (id: string, b: { equipa?: string; codigo?: string } = {}) => api<Room>(`/salas/${id}/entrar`, { method: 'POST', body: b });
export const leaveRoom = (id: string, recusar = false) => api(`/salas/${id}/sair`, { method: 'POST', body: { recusar } });
export const inviteRoom = (id: string, atletas: string[]) => api<Room>(`/salas/${id}/convidar`, { method: 'POST', body: { atletas } });
export const patchMember = (id: string, atleta: string, b: { papel?: string; estado?: string; equipa?: string | null; dados?: Record<string, unknown> }) => api<Room>(`/salas/${id}/membros/${atleta}`, { method: 'PATCH', body: b });
export const sendMessage = (conv: string, b: { tipo?: string; texto: string; dados?: Record<string, unknown> }) => api(`/conversas/${conv}/mensagens`, { method: 'POST', body: { tipo: b.tipo ?? 'texto', texto: b.texto, dados: b.dados ?? {} } });
export const dmKey = (a: string, b: string) => (a < b ? `dm:${a}:${b}` : `dm:${b}:${a}`);

export function useRooms(tipo: RoomKind, grupoId?: string) {
  const query = useApi<RoomSummary[]>(`/salas?tipo=${tipo}${grupoId ? `&grupoId=${encodeURIComponent(grupoId)}` : ''}`);
  return { ...query, data: query.data?.filter((room) => room.tipo === tipo) ?? null };
}

/** Sala com actualização a cada `everyMs` (salas de espera e ecrãs ao vivo). */
export function useRoom(id: string | undefined | null, everyMs = 0, expected?: RoomKind) {
  const q = useApi<Room>(id ? `/salas/${encodeURIComponent(id)}` : null);
  const invalid = !!q.data && (!isRoomKind(q.data.tipo) || (!!expected && q.data.tipo !== expected));
  const reload = useRef(q.reload);
  reload.current = q.reload;
  useEffect(() => {
    if (!id || !everyMs || invalid || (q.error && [401, 403, 404].includes(q.error.status))) return;
    const t = setInterval(() => reload.current(), everyMs);
    return () => clearInterval(t);
  }, [id, everyMs, invalid, q.error?.status]);
  if (!id) return { ...q, data: null, error: new ApiError('SALA_INDISPONIVEL', 'Escolhe uma sala para continuar.', 404) };
  if (q.error && [401, 403, 404].includes(q.error.status)) return { ...q, data: null };
  if (invalid) return { ...q, data: null, error: new ApiError('SALA_INDISPONIVEL', 'Esta sala não está disponível no MUNTU RUN.', 404) };
  // Uma mudança de link não deve abrir a sala anterior enquanto chega a nova.
  if (q.data && q.data.id !== id) return { ...q, data: null };
  return q;
}

/** Mensagens de uma conversa, lidas de novo a cada 4 s enquanto o ecrã está aberto. */
export function useMessages(conv: string | null, everyMs = 4000) {
  const q = useApi<any[]>(conv ? `/conversas/${conv}/mensagens` : null);
  const reload = useRef(q.reload);
  reload.current = q.reload;
  useEffect(() => {
    if (!conv || !everyMs) return;
    const t = setInterval(() => reload.current(), everyMs);
    return () => clearInterval(t);
  }, [conv, everyMs]);
  return q;
}

// Um link de uma sala pública pode ser aberto por espectadores e convidados.
// Só os participantes confirmados passam à contagem e ao acesso ao GPS.
export function isRunParticipant(room: Room) {
  return !!room.eu && ['aceite', 'inscrito', 'pago', 'pronto'].includes(room.eu.estado) &&
    !['espectador', 'fiscal', 'reserva', 'copiloto'].includes(room.eu.papel);
}

/** Participantes por estado. */
export const paidCount = (r: Room | null | undefined) => (r?.membros ?? []).filter((m) => m.estado === 'pago' || m.estado === 'pronto').length;
export const activeMembers = (r: Room | null | undefined) => (r?.membros ?? []).filter((m) => !['recusado', 'saiu'].includes(m.estado));
