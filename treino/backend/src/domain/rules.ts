import { addDays, luandaDate, luandaInstant, luandaMinutes, weekStart } from '../common/clock.js';

/* ═════════════ Chase: equilíbrio da perseguição (CH1, RN-T41) ═════════════ */

/** Previsão de Riegel: tempo numa distância a partir de uma marca noutra. */
export const riegel = (timeS: number, fromM: number, toM: number) => timeS * (toM / fromM) ** 1.06;

/** Função de distribuição normal (aproximação de Abramowitz e Stegun). */
function phi(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989423 * Math.exp((-x * x) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
}
/** Variação típica de uma pessoa de um dia para o outro: 3 % do tempo. */
const SPREAD = 0.03;

/**
 * Hipótese de quem persegue apanhar quem foge antes da meta. Quem foge parte
 * `headStartS` segundos antes; é apanhado se vantagem + tempo de quem persegue
 * for menor que o tempo de quem foge. Cada tempo previsto tem incerteza normal de 3 %.
 */
export function chaseChance(chaserS: number, runnerS: number, headStartS: number): number {
  const sigma = Math.hypot(chaserS * SPREAD, runnerS * SPREAD);
  return phi((runnerS - headStartS - chaserS) / sigma);
}

/** Vantagem (s) que dá 50 % a cada um e a hipótese de cada opção oferecida no ecrã. */
export function chaseSuggestion(chaserS: number, runnerS: number, distanceM: number, optionsS = [60, 120, 180]) {
  const fair = Math.max(0, Math.round(runnerS - chaserS));
  const runnerPace = runnerS / distanceM;
  return {
    vantagemJustaS: fair,
    opcoes: [
      ...optionsS.map((s) => ({ tipo: 'tempo' as const, valor: s, hipotesePerseguidor: round2(chaseChance(chaserS, runnerS, s)) })),
      { tipo: 'distancia' as const, valor: 400, hipotesePerseguidor: round2(chaseChance(chaserS, runnerS, 400 * runnerPace)) },
    ],
  };
}
const round2 = (x: number) => Math.round(x * 100) / 100;

/* ═════════════ Race Moments (RC5, RN-T34) ═════════════ */

export type Moment = { km: number; tipo: 'ultrapassagem' | 'recuperacao' | 'aproximacao' | 'recorde'; titulo: string; detalhe: string };

/**
 * Momentos da corrida de uma pessoa, a partir dos pontos de controlo (tempo
 * acumulado a cada km) de todos os que terminaram. Numa corrida assíncrona a
 * posição a cada km é a ordem pelos tempos acumulados nesse km.
 */
export function raceMoments(entries: { userId: string; name: string; checkpoints: number[] }[], me: string, personalBestS?: number | null): Moment[] {
  const mine = entries.find((e) => e.userId === me);
  if (!mine) return [];
  const kms = Math.min(...entries.map((e) => e.checkpoints.length));
  const posAt = (k: number) => [...entries].sort((a, b) => a.checkpoints[k]! - b.checkpoints[k]!);
  const out: Moment[] = [];
  let bestPos = Infinity;
  let lostPos = false;
  let prev = posAt(0).findIndex((e) => e.userId === me);
  bestPos = prev;
  for (let k = 1; k < kms; k++) {
    const order = posAt(k);
    const pos = order.findIndex((e) => e.userId === me);
    if (pos < prev) {
      const passed = order[pos + 1]!;
      const gained = (passed.checkpoints[k]! - passed.checkpoints[k - 1]!) - (mine.checkpoints[k]! - mine.checkpoints[k - 1]!);
      if (lostPos && pos <= bestPos) out.push({ km: k + 1, tipo: 'recuperacao', titulo: `Recuperaste o ${pos + 1}.º lugar`, detalhe: `Passaste ${first(passed.name)} no km ${k + 1}` });
      else out.push({ km: k + 1, tipo: 'ultrapassagem', titulo: `Passaste ${first(passed.name)}`, detalhe: `Ganhaste ${Math.max(1, Math.round(gained))} s nesse km` });
      lostPos = false;
    } else if (pos > prev) lostPos = true;
    bestPos = Math.min(bestPos, pos);
    prev = pos;
  }
  const order = posAt(kms - 1);
  const pos = order.findIndex((e) => e.userId === me);
  if (pos > 0 && kms >= 3) {
    const ahead = order[pos - 1]!;
    const gapBefore = mine.checkpoints[kms - 3]! - ahead.checkpoints[kms - 3]!;
    const gapNow = mine.checkpoints[kms - 1]! - ahead.checkpoints[kms - 1]!;
    if (gapNow < gapBefore && gapNow < 60) out.push({ km: kms, tipo: 'aproximacao', titulo: `A ${Math.round(gapNow)} s de ${first(ahead.name)}`, detalhe: `Tiraste ${Math.round(gapBefore - gapNow)} s nos últimos 2 km` });
  }
  const total = mine.checkpoints[mine.checkpoints.length - 1]!;
  if (personalBestS && total < personalBestS) out.push({ km: mine.checkpoints.length, tipo: 'recorde', titulo: 'Recorde pessoal', detalhe: `−${mmss(personalBestS - total)}` });
  return out;
}
const first = (n: string) => n.split(' ')[0] ?? n;
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

/** Categoria de uma pessoa numa corrida (RN-T32). */
export function inCategory(cat: string, p: { sex: string | null; birthYear: number | null }, raceYear: number): boolean {
  if (cat === 'geral') return true;
  if (cat === 'feminino') return p.sex === 'f';
  if (cat === 'masculino') return p.sex === 'm';
  const m = /^(\d{2})\+$/.exec(cat);
  if (m) return p.birthYear !== null && raceYear - p.birthYear >= Number(m[1]);
  return false;
}

/* ═════════════ Pontos e níveis (RW1, RN-T60 a RN-T66) ═════════════ */

export const POINTS = {
  semana3: 120,
  recorde: 200,
  desafio: 150,
  metaEquipa: 180,
  territorio: 100,
  convite: 50,
} as const;
export type PointsReason = keyof typeof POINTS | 'troca';

/** Só as primeiras 2 h de treino por dia dão pontos (RN-T62). */
export const DAILY_POINTS_CAP_S = 2 * 3600;

/** Pontos ganhos (sem contar trocas) necessários para cada nível. */
export const LEVELS = [0, 100, 300, 600, 1000, 1500, 2000, 2800, 3700, 4800, 6000, 7500, 9500, 12000];
export function levelOf(earned: number) {
  let level = 1;
  for (let i = 0; i < LEVELS.length; i++) if (earned >= LEVELS[i]!) level = i + 1;
  const next = LEVELS[level] ?? null;
  return { nivel: level, proximoNivelEm: next, faltam: next === null ? 0 : next - earned };
}

/* ═════════════ Sequência de semanas (N1, RN-T07) ═════════════ */

/**
 * Semanas seguidas a cumprir o objectivo (dias com actividade ≥ objectivo).
 * A semana em curso só conta se já cumpriu; se ainda não cumpriu, não quebra a sequência.
 */
export function weekStreak(activeDays: string[], weekGoal: number, today: string): number {
  const perWeek = new Map<string, Set<string>>();
  for (const d of activeDays) {
    const w = weekStart(d);
    if (!perWeek.has(w)) perWeek.set(w, new Set());
    perWeek.get(w)!.add(d);
  }
  const met = (w: string) => (perWeek.get(w)?.size ?? 0) >= weekGoal;
  let w = weekStart(today);
  let streak = met(w) ? 1 : 0;
  w = addDays(w, -7);
  while (met(w)) {
    streak++;
    w = addDays(w, -7);
  }
  return streak;
}

/* ═════════════ Avisos (FU10, RN-T70 a RN-T72) ═════════════ */

export type NotifyPrefs = { max3?: boolean; silencio?: boolean };
export const NOTIFY_DEFAULTS: Required<NotifyPrefs> = { max3: true, silencio: true };
const QUIET_FROM = 22 * 60;
const QUIET_TO = 6 * 60;
const DIGEST_AT = 20;

/**
 * Decide como e quando sai um aviso: push já, push às 06:00 (silêncio) ou no
 * resumo das 20:00 (já houve 3 hoje). Avisos de segurança ignoram o limite, nunca o silêncio.
 */
export function decideDelivery(now: Date, prefs: NotifyPrefs, pushesToday: number, urgent = false): { delivery: 'push' | 'resumo'; at: Date } {
  const p = { ...NOTIFY_DEFAULTS, ...prefs };
  const today = luandaDate(now);
  const m = luandaMinutes(now);
  if (p.silencio && (m >= QUIET_FROM || m < QUIET_TO)) {
    const day = m >= QUIET_FROM ? addDays(today, 1) : today;
    return { delivery: 'push', at: luandaInstant(day, 6) };
  }
  if (p.max3 && !urgent && pushesToday >= 3) {
    const day = m < DIGEST_AT * 60 ? today : addDays(today, 1);
    return { delivery: 'resumo', at: luandaInstant(day, DIGEST_AT) };
  }
  return { delivery: 'push', at: now };
}
