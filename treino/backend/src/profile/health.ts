import { sql } from 'drizzle-orm';
import { rows, type Exec } from '../db/database.js';

export type HealthDay = { dia: string; fcRepouso?: number | null; vo2?: number | null; sonoMin?: number | null; passos?: number | null };

/** Guarda os dias que o telemóvel ou o relógio mandaram (o mais recente substitui). */
export async function saveHealth(ex: Exec, userId: string, days: HealthDay[], source: string) {
  for (const d of days)
    await ex.execute(sql`
      INSERT INTO health_days (user_id, day, rest_hr, vo2, sleep_min, steps, source, updated_at)
      VALUES (${userId}, ${d.dia}, ${d.fcRepouso ?? null}, ${d.vo2 ?? null}, ${d.sonoMin ?? null}, ${d.passos ?? null}, ${source}, now())
      ON CONFLICT (user_id, day) DO UPDATE SET
        rest_hr = coalesce(excluded.rest_hr, health_days.rest_hr), vo2 = coalesce(excluded.vo2, health_days.vo2),
        sleep_min = coalesce(excluded.sleep_min, health_days.sleep_min), steps = coalesce(excluded.steps, health_days.steps),
        source = excluded.source, updated_at = now()`);
  return { guardados: days.length };
}

/** MO3: média dos últimos 7 dias e a diferença para os 7 anteriores. */
export async function healthSummary(ex: Exec, userId: string, today: string) {
  const r = await rows<{ w: number; hr: number | null; vo2: number | null; sleep: number | null; steps: number | null; n: number; src: string | null }>(ex, sql`
    SELECT CASE WHEN day > ${today}::date - 7 THEN 0 ELSE 1 END AS w,
      avg(rest_hr)::float AS hr, avg(vo2)::float AS vo2, avg(sleep_min)::float AS sleep, avg(steps)::float AS steps, count(*)::int AS n, max(source) AS src
    FROM health_days WHERE user_id = ${userId} AND day > ${today}::date - 14 AND day <= ${today}::date GROUP BY 1`);
  const now = r.find((x) => x.w === 0);
  const before = r.find((x) => x.w === 1);
  if (!now) return { ligado: false, fonte: null, fcRepouso: null, vo2: null, sonoMin: null, passos: null };
  const delta = (a: number | null | undefined, b: number | null | undefined, pct = false) => (a == null || b == null ? null : pct ? Math.round(((a - b) / b) * 100) : Math.round(a - b));
  const round = (v: number | null) => (v == null ? null : Math.round(v));
  return {
    ligado: true,
    fonte: now.src,
    fcRepouso: { valor: round(now.hr), diferenca: delta(now.hr, before?.hr) },
    vo2: { valor: round(now.vo2), diferenca: delta(now.vo2, before?.vo2) },
    sonoMin: { valor: round(now.sleep), diferenca: delta(now.sleep, before?.sleep) },
    passos: { valor: round(now.steps), diferencaPct: delta(now.steps, before?.steps, true) },
  };
}
