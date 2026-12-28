import { sql } from 'drizzle-orm';
import { run } from '../db/running.js';
import { uuidv7 } from '../common/ids.js';
import { notFound } from '../common/errors.js';
import { one, rows, type Exec } from '../db/database.js';
import { haversine, type Pt } from '../domain/geo.js';
import { placeAt } from '../domain/places.js';

/** Área fechada (km²) pela volta: ida e volta pela mesma rua não é um círculo. */
const areaKm2 = (pts: [number, number][]) => {
  if (pts.length < 3) return 0;
  const k = Math.cos((pts[0]![0] * Math.PI) / 180);
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [y1, x1] = pts[i]!;
    const [y2, x2] = pts[(i + 1) % pts.length]!;
    a += x1 * 111_320 * k * (y2 * 110_540) - x2 * 111_320 * k * (y1 * 110_540);
  }
  return Math.abs(a) / 2 / 1e6;
};
const thin = (pts: [number, number][], max = 60) => {
  const step = Math.max(1, Math.ceil(pts.length / max));
  return pts.filter((_, i) => i % step === 0);
};

/**
 * MO4 · Os meus percursos: as corridas agrupadas pela mesma volta (partida a menos de 150 m e
 * distância a menos de 5 %), com quantas vezes, o melhor tempo e o mês em números.
 */
export async function myRoutes(db: Exec, userId: string, monthStart: string) {
  const acts = await rows<{ id: string; distance_m: number; moving_s: number; track: Pt[] }>(db, sql`
    SELECT id, distance_m, moving_s, track FROM activities
    WHERE user_id = ${userId} AND sport = 'corrida' AND status = 'valida' AND track IS NOT NULL AND distance_m >= 800
    ORDER BY started_at DESC LIMIT 400`);
  const groups: { ids: string[]; distanciaM: number; melhorS: number; s: Pt; pontos: [number, number][] }[] = [];
  for (const a of acts) {
    if (a.track.length < 5) continue;
    const s = a.track[0]!;
    const g = groups.find((x) => Math.abs(x.distanciaM - a.distance_m) <= x.distanciaM * 0.05 && haversine(x.s[0], x.s[1], s[0], s[1]) < 150);
    if (g) {
      g.ids.push(a.id);
      g.melhorS = Math.min(g.melhorS, a.moving_s);
    } else groups.push({ ids: [a.id], distanciaM: a.distance_m, melhorS: a.moving_s, s, pontos: thin(a.track.map((p) => [p[0], p[1]])) });
  }
  groups.sort((x, y) => y.ids.length - x.ids.length);
  const closed = (p: [number, number][]) => p.length > 4 && haversine(p[0]![0], p[0]![1], p[p.length - 1]![0], p[p.length - 1]![1]) < 150 && areaKm2(p) > 0.02;
  const m = await one<{ n: number; km: number }>(db, sql`
    SELECT count(*)::int AS n, coalesce(sum(valid_distance_m), 0)::float / 1000 AS km FROM activities
    WHERE user_id = ${userId} AND sport = 'corrida' AND day >= ${monthStart}::date`);
  return {
    percursos: groups.slice(0, 20).map((g) => {
      const z = placeAt(g.s[0], g.s[1]).zona;
      const da = z && ['Ilha', 'Marginal'].includes(z) ? 'da' : 'do';
      return { id: g.ids[0]!, nome: z ? `${closed(g.pontos) ? 'Círculo' : 'Volta'} ${da} ${z}` : `Volta de ${Math.round(g.distanciaM / 100) / 10} km`, vezes: g.ids.length, melhorS: g.melhorS, distanciaM: g.distanciaM, pontos: g.pontos };
    }),
    mes: { corridas: m?.n ?? 0, km: Math.round((m?.km ?? 0) * 10) / 10, percursos: groups.length },
  };
}

export async function savedRoutes(db: Exec, userId: string) {
  const list = await rows<{ id: string; name: string; distance_m: number; points: [number, number][]; created_at: Date | string }>(db, sql`
    SELECT id, name, distance_m, points, created_at FROM saved_routes WHERE user_id = ${userId} ORDER BY created_at DESC LIMIT 50`);
  return list.map((r) => ({ id: r.id, nome: r.name, distanciaM: r.distance_m, pontos: r.points, criado: new Date(r.created_at).toISOString() }));
}
export async function saveRoute(db: Exec, userId: string, b: { nome: string; distanciaM: number; pontos: [number, number][] }) {
  const id = uuidv7();
  await db.execute(sql`INSERT INTO saved_routes (id, user_id, name, distance_m, points) VALUES (${id}, ${userId}, ${b.nome}, ${b.distanciaM}, ${JSON.stringify(thin(b.pontos, 400))}::jsonb)`);
  return { id };
}
export async function deleteRoute(db: Exec, userId: string, id: string) {
  const r = await one(db, sql`DELETE FROM saved_routes WHERE id = ${id} AND user_id = ${userId} RETURNING id`);
  if (!r) throw notFound('Percurso');
  return { ok: true };
}

/**
 * MO5 · Segmento: a mesma volta corrida por toda a gente (partida a menos de 150 m e distância a
 * menos de 5 %), o melhor tempo de cada atleta, a tua posição e o líder. Só corridas públicas e as tuas.
 */
export async function segment(db: Exec, userId: string, activityId: string) {
  const a = await one<{ id: string; user_id: string; distance_m: number; track: Pt[] | null; visibility: string }>(db, sql`SELECT id, user_id, distance_m, track, visibility FROM ${run.activities} activities WHERE id = ${activityId}`);
  if (!a?.track?.length || (a.user_id !== userId && a.visibility !== 'todos')) throw notFound('Segmento');
  const s = a.track[0]!;
  const near = await rows<{ user_id: string; name: string; moving_s: number; started_at: Date | string; track: Pt[] }>(db, sql`
    SELECT x.user_id, u.name, x.moving_s, x.started_at, x.track FROM activities x JOIN users u ON u.id = x.user_id
    WHERE x.sport = 'corrida' AND x.status = 'valida' AND x.track IS NOT NULL AND u.deleted_at IS NULL
      AND (x.user_id = ${userId} OR x.visibility = 'todos')
      AND x.distance_m BETWEEN ${Math.round(a.distance_m * 0.95)} AND ${Math.round(a.distance_m * 1.05)}
    ORDER BY x.moving_s LIMIT 3000`);
  const best = new Map<string, { nome: string; tempoS: number; quando: string }>();
  for (const x of near) {
    const p = x.track[0];
    if (!p || haversine(p[0], p[1], s[0], s[1]) > 150 || best.has(x.user_id)) continue;
    best.set(x.user_id, { nome: x.name, tempoS: x.moving_s, quando: new Date(x.started_at).toISOString() });
  }
  const list = [...best.entries()].map(([id, v]) => ({ atletaId: id, ...v, eu: id === userId })).sort((x, y) => x.tempoS - y.tempoS).map((x, i) => ({ ...x, posicao: i + 1 }));
  const z = placeAt(s[0], s[1]).zona;
  const pts = a.track.map((p) => [p[0], p[1]] as [number, number]);
  const end = pts[pts.length - 1]!;
  const closed = haversine(s[0], s[1], end[0], end[1]) < 150 && areaKm2(pts) > 0.02;
  return {
    nome: z ? `${closed ? 'Círculo' : 'Volta'} ${['Ilha', 'Marginal'].includes(z) ? 'da' : 'do'} ${z}` : `Volta de ${Math.round(a.distance_m / 100) / 10} km`,
    distanciaM: a.distance_m,
    pontos: thin(pts, 200),
    total: list.length,
    lider: list[0] ?? null,
    eu: list.find((x) => x.eu) ?? null,
    classificacao: list.slice(0, 10),
  };
}
