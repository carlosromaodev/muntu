import { DomainError } from '../common/errors.js';

export const ROOM_KINDS = ['corrida-grupo', 'despique-vivo', 'foge', 'gvg', 'evento', 'cobranca', 'proposta', 'desafio-marca', 'sombra-dupla', 'desafio'] as const;
export const RUN_GAMES = ['corrida', 'percurso', 'sombra', 'foge', 'revezamento', 'gvg'];
export const RUN_MODES = ['corrida', 'trail'];
export const TEAM_MODES = ['piloto', 'ritmo', 'despique', 'territorio', 'vantagem'];
export const BRAND_MODES = ['km', 'territorio', 'despique', 'estafeta'];

// As categorias de eventos são distâncias. Usar a mesma regra no SQL e nas entradas da API.
export const RUN_DISTANCE = /^([1-9][0-9]*([.,][0-9]+)?|0[.,][0-9]*[1-9][0-9]*) *(km|m)$/i;
const isDistance = (v: unknown): v is string => typeof v === 'string' && RUN_DISTANCE.test(v);
export function eventData(kind: string, data: Record<string, unknown>) {
  if (kind !== 'evento' || !Array.isArray(data.categorias)) return data;
  // Um evento antigo pode conter simultaneamente 5 km e uma caminhada. Não reescrever o original.
  return { ...data, categorias: data.categorias.filter(isDistance) };
}

export function validateRoomData(kind: string, data: Record<string, unknown>) {
  const modes = kind === 'gvg' ? TEAM_MODES : RUN_MODES;
  if ((data.desporto !== undefined && data.desporto !== 'corrida')
    || (data.modalidade !== undefined && (typeof data.modalidade !== 'string' || !modes.includes(data.modalidade)))
    || (data.jogo !== undefined && (typeof data.jogo !== 'string' || !RUN_GAMES.includes(data.jogo)))
    || (kind === 'desafio-marca' && data.tipo !== undefined && (typeof data.tipo !== 'string' || !BRAND_MODES.includes(data.tipo)))
    || 'maquinas' in data || 'exercicios' in data || 'series' in data) {
    throw new DomainError('DADOS_INVALIDOS', 'Escolhe uma modalidade de corrida.');
  }
  if (kind === 'evento' && data.categorias !== undefined &&
    (!Array.isArray(data.categorias) || !data.categorias.length || !data.categorias.every(isDistance))) {
    throw new DomainError('DADOS_INVALIDOS', 'Indica as distâncias de corrida em metros ou quilómetros.');
  }
}

export function validateParticipant(kind: string, data: Record<string, unknown>, event: Record<string, unknown>) {
  if (kind === 'evento' && data.categoria !== undefined &&
    (!isDistance(data.categoria) || (Array.isArray(event.categorias) && !event.categorias.includes(data.categoria)))) {
    throw new DomainError('DADOS_INVALIDOS', 'Escolhe uma distância disponível nesta corrida.');
  }
}
