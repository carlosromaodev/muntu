import { sql } from 'drizzle-orm';
import { run } from '../db/running.js';
import { rows, type Exec } from '../db/database.js';

/** Uma linha do calendário (FU11): o quê, quando, o estado para esta pessoa e para onde a app leva. */
export type CalItem = { id: string; tipo: string; titulo: string; sub: string; quando: string; estado: 'inscrito' | 'a_tua_vez' | 'talvez' | 'ver'; link: string };

const DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
/** Luanda é UTC+1 o ano todo. */
const luanda = (d: Date) => new Date(d.getTime() + 3600_000);
const hhmm = (d: Date) => luanda(d).toISOString().slice(11, 16);
const GAME: Record<string, string> = { corrida: 'Despique', percurso: 'Percurso', sombra: 'Sombra', foge: 'Foge!', revezamento: 'Revezamento' };

/**
 * FU11 · Calendário: desafios e salas onde estás, corridas assíncronas, estafetas, treinos dos teus grupos
 * (pelos horários do grupo) e o fecho da temporada de território.
 */
export async function calendar(db: Exec, userId: string, now: Date, days = 45): Promise<CalItem[]> {
  const until = new Date(now.getTime() + days * 86_400_000);
  const from = new Date(now.getTime() - 12 * 3600_000);
  const out: CalItem[] = [];

  const rooms = await rows<{ id: string; kind: string; title: string; data: Record<string, any>; starts_at: Date | string; status: string; my: string; owner: boolean }>(db, sql`
    SELECT r.id, r.kind, r.title, r.data, r.starts_at, r.status, m.status AS my, r.owner_id = ${userId} AS owner
    FROM ${run.rooms} r JOIN ${run.participants} m ON m.room_id = r.id AND m.user_id = ${userId}
    WHERE r.starts_at BETWEEN ${from.toISOString()} AND ${until.toISOString()} AND r.status IN ('aberta', 'a_decorrer', 'pausada')
      AND m.status NOT IN ('recusado', 'saiu') AND r.kind NOT IN ('cobranca', 'proposta')`);
  for (const r of rooms) {
    const at = new Date(r.starts_at);
    const jogo = GAME[String(r.data.jogo ?? '')] ?? null;
    const local = (r.data.local as { nome?: string } | null)?.nome;
    const km = r.data.distanciaM ? `${Math.round(Number(r.data.distanciaM) / 1000)} km` : null;
    const link = r.kind === 'evento' ? `/eventos?id=${r.id}` : r.kind === 'corrida-grupo' ? `/corrida-grupo?id=${r.id}` : r.kind === 'gvg' ? `/gvg/equipa?id=${r.id}` : `/sala?id=${r.id}`;
    out.push({
      id: `sala:${r.id}`,
      tipo: r.kind,
      titulo: jogo && km ? `${jogo} ${km}${r.data.onde === 'distancia' ? ' · à distância' : ''}` : r.title,
      sub: [jogo && km ? r.title : null, local, hhmm(at)].filter(Boolean).join(' · '),
      quando: at.toISOString(),
      estado: ['inscrito', 'aceite', 'pago', 'pronto'].includes(r.my) ? 'inscrito' : r.my === 'convidado' ? 'talvez' : 'ver',
      link,
    });
  }

  const races = await rows<{ id: string; name: string; distance_m: number; closes_at: Date | string; mine: boolean; done: boolean }>(db, sql`
    SELECT r.id, r.name, r.distance_m, r.closes_at,
      EXISTS (SELECT 1 FROM race_entries e WHERE e.race_id = r.id AND e.user_id = ${userId}) AS mine,
      EXISTS (SELECT 1 FROM race_entries e WHERE e.race_id = r.id AND e.user_id = ${userId} AND e.finished_at IS NOT NULL) AS done
    FROM ${run.races} r WHERE r.closes_at BETWEEN ${now.toISOString()} AND ${until.toISOString()}
      AND (r.group_id IS NULL OR EXISTS (SELECT 1 FROM group_members g WHERE g.group_id = r.group_id AND g.user_id = ${userId} AND g.status = 'activo'))`);
  for (const r of races)
    out.push({ id: `corrida:${r.id}`, tipo: 'corrida', titulo: /\d\s*km/.test(r.name) ? r.name : `${r.name} · ${Math.round(r.distance_m / 1000)} km`, sub: r.mine ? (r.done ? 'Já correste' : 'Assíncrona · corres quando quiseres') : 'Corrida assíncrona', quando: new Date(r.closes_at).toISOString(), estado: r.mine && !r.done ? 'inscrito' : 'ver', link: `/race?id=${r.id}` });

  const relays = await rows<{ id: string; name: string; deadline: Date | string; leg: number; legs: number }>(db, sql`
    SELECT r.id, r.name, r.deadline, m.leg, (SELECT count(*)::int FROM relay_members x WHERE x.relay_id = r.id) AS legs
    FROM relays r JOIN relay_members m ON m.relay_id = r.id AND m.user_id = ${userId}
    WHERE r.completed_at IS NULL AND r.deadline BETWEEN ${now.toISOString()} AND ${until.toISOString()}`);
  for (const r of relays)
    out.push({ id: `estafeta:${r.id}`, tipo: 'estafeta', titulo: `Estafeta · ${r.name}`, sub: `Etapa ${r.leg} de ${r.legs}`, quando: new Date(r.deadline).toISOString(), estado: 'a_tua_vez', link: `/estafeta?id=${r.id}` });

  // Treinos dos grupos: próximas datas pelos horários (Ter 06:00 · Belas Shopping).
  const groups = await rows<{ id: string; name: string; schedules: { dia: string; hora: string; local?: string; treino?: string }[] | null }>(db, sql`
    SELECT g.id, g.name, g.schedules FROM ${run.groups} g JOIN group_members m ON m.group_id = g.id AND m.user_id = ${userId} AND m.status = 'activo'`);
  for (const g of groups)
    for (const h of g.schedules ?? []) {
      const dow = DAYS.findIndex((d) => d.toLowerCase() === String(h.dia).slice(0, 3).toLowerCase());
      if (dow < 0 || !/^\d{1,2}:\d{2}$/.test(h.hora)) continue;
      const base = luanda(now);
      // Só a próxima semana: os treinos repetem-se e encheriam a lista.
      for (let w = 0; w < 1; w++) {
        const d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + ((dow - base.getUTCDay() + 7) % 7) + w * 7));
        const [hh, mm] = h.hora.split(':').map(Number);
        const at = new Date(d.getTime() + (hh! * 60 + mm!) * 60_000 - 3600_000);
        if (at < now || at > until) continue;
        out.push({ id: `treino:${g.id}:${at.toISOString()}`, tipo: 'treino', titulo: 'Corrida do grupo', sub: [h.hora, h.local, h.treino].filter(Boolean).join(' · '), quando: at.toISOString(), estado: 'talvez', link: `/grupo?id=${g.id}` });
      }
    }

  // Fecho da temporada de território (último dia do mês, 23:59 em Luanda).
  const l = luanda(now);
  const end = new Date(Date.UTC(l.getUTCFullYear(), l.getUTCMonth() + 1, 1) - 3600_000 - 60_000);
  if (end <= until) out.push({ id: `temporada:${end.toISOString().slice(0, 7)}`, tipo: 'territorio', titulo: 'Fecho da temporada de território', sub: 'Os territórios recomeçam no dia 1', quando: end.toISOString(), estado: 'ver', link: '/territorio' });

  return out.sort((a, b) => a.quando.localeCompare(b.quando));
}
