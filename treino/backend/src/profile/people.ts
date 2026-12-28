import { sql } from 'drizzle-orm';
import { notFound } from '../common/errors.js';
import { one, type Exec } from '../db/database.js';

export type Privacy = {
  actividades: 'todos' | 'seguidores' | 'amigos' | 'eu';
  nomeRankings: 'nome' | 'iniciais' | 'anonimo';
  localizacaoAoVivo: boolean;
  espectadores: boolean;
  zonaPrivada: boolean;
};
/** Por omissão: actividades só para amigos, zona privada ligada (FU9, RN-T10). */
export const PRIVACY_DEFAULTS: Privacy = { actividades: 'amigos', nomeRankings: 'nome', localizacaoAoVivo: true, espectadores: true, zonaPrivada: true };

export type UserRow = {
  id: string;
  phone: string;
  name: string;
  interests: number[];
  level: number;
  week_goal: number;
  sex: 'f' | 'm' | null;
  birth_year: number | null;
  color: string;
  privacy: Partial<Privacy>;
  notify: Record<string, boolean>;
  onboarded_at: Date | string | null;
  username: string | null;
  photo: string | null;
  city: string | null;
  birth_date: Date | string | null;
  goal?: string | null;
  days_per_week?: number | null;
  bio?: string;
  terms_version?: string | null;
  deleted_at?: Date | string | null;
};

export async function getUser(ex: Exec, id: string): Promise<UserRow> {
  const u = await one<UserRow>(ex, sql`SELECT * FROM users WHERE id = ${id}`);
  if (!u) throw notFound('Atleta');
  return u;
}
export const privacyOf = (u: Pick<UserRow, 'privacy'>): Privacy => ({ ...PRIVACY_DEFAULTS, ...(u.privacy ?? {}) });

/** Nome mostrado nos rankings de outra pessoa, como ela escolheu (FU9). */
export function rankingName(u: { id: string; name: string; privacy: Partial<Privacy> }, viewerId: string): string {
  if (u.id === viewerId) return `${u.name} (tu)`;
  const p = privacyOf(u);
  if (p.nomeRankings === 'anonimo') return 'Atleta';
  if (p.nomeRankings === 'iniciais')
    return u.name
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => `${w[0]!.toUpperCase()}.`)
      .join(' ');
  return u.name;
}

/** Relação entre quem vê e o dono: segue? são amigos (seguem-se os dois)? */
export async function relation(ex: Exec, viewerId: string, ownerId: string) {
  if (viewerId === ownerId) return { self: true, follows: true, friends: true };
  const r = await one<{ a: boolean; b: boolean }>(ex, sql`
    SELECT EXISTS (SELECT 1 FROM follows WHERE follower_id = ${viewerId} AND followee_id = ${ownerId}) AS a,
           EXISTS (SELECT 1 FROM follows WHERE follower_id = ${ownerId} AND followee_id = ${viewerId}) AS b`);
  return { self: false, follows: !!r?.a, friends: !!r?.a && !!r?.b };
}

/** Pode ver uma actividade com esta visibilidade? (RN-T11) */
export function canSee(rel: { self: boolean; follows: boolean; friends: boolean }, visibility: string) {
  if (rel.self) return true;
  if (visibility === 'todos') return true;
  if (visibility === 'seguidores') return rel.follows;
  if (visibility === 'amigos') return rel.friends;
  return false;
}
