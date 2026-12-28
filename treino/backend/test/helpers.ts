import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';
import { Clock } from '../src/common/clock.js';
import { uuidv7 } from '../src/common/ids.js';
import { loadEnv } from '../src/config/env.js';
import type { Pt } from '../src/domain/geo.js';

export type Res = { status: number; body: any };

/** Aplicação real com PostgreSQL embutido em memória e relógio fixo (quinta, 5 Nov 2026, 07:30 em Luanda). */
export async function setup() {
  const env = loadEnv({ NODE_ENV: 'test', DATABASE_URL: 'memory://', ACCESS_TOKEN_MINUTES: String(60 * 24 * 365) });
  const clock = new Clock(new Date('2026-11-05T07:30:00+01:00'));
  const { app, database } = await createApp(env, { clock, logger: false });
  const call = async (method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, body?: unknown, token?: string): Promise<Res> => {
    const r = await app.inject({ method, url: `/v1${url}`, payload: body as any, headers: token ? { authorization: `Bearer ${token}` } : {} });
    return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null };
  };
  return { app, database, clock, env, call, close: async () => { await app.close(); await database.close(); } };
}
export type T = Awaited<ReturnType<typeof setup>>;

let seq = 0;
export const phone = () => `92${String(1000000 + ++seq).slice(-7)}`;
export const key = () => randomUUID();

/** Cria conta pelo código SMS e completa o perfil. */
export async function athlete(t: T, name: string, extra: Record<string, unknown> = {}) {
  const tel = phone();
  const c = await t.call('POST', '/auth/codigo', { telefone: tel });
  if (c.status !== 201) throw new Error(`código falhou: ${JSON.stringify(c.body)}`);
  const v = await t.call('POST', '/auth/verificar', { telefone: tel, codigo: c.body.codigoDev });
  if (v.status !== 200) throw new Error(`verificar falhou: ${JSON.stringify(v.body)}`);
  const token = v.body.accessToken as string;
  const p = await t.call('PATCH', '/eu/perfil', { nome: name, ...extra }, token);
  if (p.status !== 200) throw new Error(`perfil falhou: ${JSON.stringify(p.body)}`);
  return { token, id: v.body.userId as string, phone: tel, refresh: v.body.refreshToken as string };
}
export type Athlete = Awaited<ReturnType<typeof athlete>>;

/** Talatona, Luanda. */
export const TALATONA: [number, number] = [-8.917, 13.183];
// Metros por grau na mesma esfera do haversine (raio 6 371 008,8 m).
const M_PER_DEG = (6_371_008.8 * Math.PI) / 180;
const M_LAT = 1 / M_PER_DEG;
const mLng = (lat: number) => 1 / (M_PER_DEG * Math.cos((lat * Math.PI) / 180));

/** Volta circular de raio `r` metros, a `pace` s/km, um ponto a cada `step` s. Fecha no início. */
export function loop(center: [number, number], r: number, pace = 300, step = 5, hr = true): Pt[] {
  const perim = 2 * Math.PI * r;
  const total = (perim / 1000) * pace;
  const pts: Pt[] = [];
  for (let t = 0; t <= total + 0.001; t += step) {
    const a = (t / total) * 2 * Math.PI;
    const p: Pt = [center[0] + r * Math.sin(a) * M_LAT, center[1] + r * Math.cos(a) * mLng(center[0]), Math.round(t)];
    if (hr) p.push(150);
    pts.push(p);
  }
  pts.push([pts[0]![0], pts[0]![1], Math.ceil(total), ...(hr ? [150] : [])] as Pt);
  return pts;
}

/** Corrida em linha recta para norte: `km` quilómetros a `pace` s/km (ou ritmos por km). */
export function line(start: [number, number], km: number, pace: number | number[] = 300, step = 5, hr = true): Pt[] {
  const paces = Array.isArray(pace) ? pace : Array(Math.ceil(km)).fill(pace);
  const pts: Pt[] = [];
  let t = 0;
  let d = 0;
  const push = () => pts.push([start[0] + d * M_LAT, start[1], Math.round(t * 10) / 10, ...(hr ? [150] : [])] as Pt);
  push();
  while (d < km * 1000 - 1e-6) {
    const p = paces[Math.min(paces.length - 1, Math.floor(d / 1000))]!;
    const dd = Math.min(step * (1000 / p), km * 1000 - d);
    d += dd;
    t += dd * (p / 1000);
    push();
  }
  return pts;
}

/** Envia uma actividade que terminou agora (pelo relógio dos testes). */
export async function run(t: T, a: Athlete, pts: Pt[], extra: Record<string, unknown> = {}, endsAt = t.clock.now()) {
  const dur = pts[pts.length - 1]![2];
  const inicio = new Date(endsAt.getTime() - dur * 1000).toISOString();
  const r = await t.call('POST', '/actividades', { id: uuidv7(), desporto: 'corrida', inicio, fim: endsAt.toISOString(), pontos: pts, ...extra }, a.token);
  return r;
}
