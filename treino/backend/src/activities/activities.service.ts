import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { run } from '../db/running.js';
import { addDays, Clock, luandaDate, weekStart } from '../common/clock.js';
import { DomainError, forbidden, notFound } from '../common/errors.js';
import { uuidv7 } from '../common/ids.js';
import { DATABASE, one, rows, type Database, type Exec, type Tx } from '../db/database.js';
import { NotifyService } from '../core/notify.service.js';
import { PointsService } from '../core/points.service.js';
import { analyseTrack, bestEfforts, RECORD_DISTANCES, shadowSeries, timeAtDistance, trimPrivate, type Pt, type Sport } from '../domain/geo.js';
import { DAILY_POINTS_CAP_S, mmss, weekStreak } from '../domain/rules.js';
import { canSee, getUser, privacyOf, relation } from '../profile/people.js';
import { RelaysService } from '../competitions/relays.service.js';
import { TerritoryService } from '../territory/territory.service.js';
import { ACHIEVEMENTS } from './achievements.js';

export type NewActivity = {
  id: string;
  desporto: Sport;
  inicio: string;
  fim: string;
  pontos?: Pt[];
  tempoMovimentoS?: number;
  fcMedia?: number;
  fonte?: 'telefone' | 'relogio' | 'cinta';
  sombraDe?: string;
};

type ActivityRow = {
  id: string;
  user_id: string;
  sport: Sport;
  started_at: Date | string;
  ended_at: Date | string;
  day: string;
  moving_s: number;
  distance_m: number;
  valid_distance_m: number;
  avg_hr: number | null;
  has_hr: boolean;
  source: string;
  status: 'valida' | 'revisao' | 'em_analise';
  visibility: string;
  flags: { fromM: number; toM: number; maxKmh: number }[];
  splits: number[];
  track: Pt[] | null;
  shadow: unknown;
  review_requested_at: Date | string | null;
};

@Injectable()
export class ActivitiesService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly clock: Clock,
    private readonly points: PointsService,
    private readonly notify: NotifyService,
    private readonly territory: TerritoryService,
    private readonly relays: RelaysService,
  ) {}

  /**
   * Grava uma actividade (MO1/MO2). Idempotente pelo id gerado na app, para a
   * sincronização sem rede poder repetir o envio (RNF-T30). Na mesma transacção:
   * validação do GPS, marcas pessoais, pontos, território, estafetas e conquistas.
   */
  async create(userId: string, a: NewActivity) {
    if (a.desporto !== 'corrida') throw new DomainError('DESPORTO_INVALIDO', 'O MUNTU RUN só regista corridas.');
    const started = new Date(a.inicio);
    const ended = new Date(a.fim);
    if (!(ended >= started)) throw new DomainError('DATAS_INVALIDAS', 'O fim da actividade tem de ser depois do início.');
    if (ended.getTime() > this.clock.now().getTime() + 5 * 60_000) throw new DomainError('DATAS_INVALIDAS', 'A actividade não pode terminar no futuro.');

    const existing = await one<{ user_id: string; sport: string }>(this.database.db, sql`SELECT user_id, sport FROM activities WHERE id = ${a.id}`);
    if (existing) {
      if (existing.user_id !== userId || existing.sport !== a.desporto) throw new DomainError('DUPLICADO', 'Já existe um registo com estes dados.', 409);
      return { ...(await this.get(userId, a.id)), repetido: true };
    }

    const pts = (a.pontos ?? []).slice().sort((x, y) => x[2] - y[2]);
    const hasGps = pts.length >= 2;
    const an = hasGps ? analyseTrack(pts, a.desporto) : null;
    const status = an && an.flags.length ? 'revisao' : 'valida';
    const avgHr = an?.avgHr ?? a.fcMedia ?? null;
    const movingS = an?.movingS ?? a.tempoMovimentoS ?? Math.round((ended.getTime() - started.getTime()) / 1000);

    const out = await this.database.tx(async (tx) => {
      // Validar a referência antes de gravar, mesmo quando o cliente não enviou percurso.
      const target = a.sombraDe ? await this.load(tx, a.sombraDe) : null;
      if (target && (!target.track || !canSee(await relation(tx, userId, target.user_id), target.visibility))) throw notFound('Sombra');
      const u = await getUser(tx, userId);
      const day = luandaDate(started);
      await tx.execute(sql`
        INSERT INTO activities (id, user_id, sport, started_at, ended_at, day, moving_s, distance_m, valid_distance_m, avg_hr, has_hr, source, status, visibility, flags, splits, track)
        VALUES (${a.id}, ${userId}, ${a.desporto}, ${started.toISOString()}, ${ended.toISOString()}, ${day}, ${movingS},
                ${an?.distanceM ?? 0}, ${an?.validDistanceM ?? 0}, ${avgHr}, ${avgHr !== null}, ${a.fonte ?? 'telefone'}, ${status},
                ${privacyOf(u).actividades}, ${JSON.stringify(an?.flags ?? [])}::jsonb, ${`{${(an?.splits ?? []).join(',')}}`}::int[],
                ${hasGps ? JSON.stringify(pts) : null}::jsonb)`);

      // Só as primeiras 2 h de treino do dia dão pontos (RN-T62).
      const before = await one<{ s: number }>(tx, sql`SELECT coalesce(sum(moving_s), 0)::int AS s FROM ${run.activities} activities WHERE user_id = ${userId} AND day = ${day} AND started_at < ${started.toISOString()} AND id <> ${a.id}`);
      const earnsPoints = status === 'valida' && (before?.s ?? 0) < DAILY_POINTS_CAP_S;
      let gained = 0;

      // Marcas pessoais: só oficiais com GPS válido e ritmo cardíaco (MO6, RN-T06).
      const records: { metrica: string; segundos: number; oficial: boolean; antes: number | null }[] = [];
      if (an && status === 'valida') {
        for (const [metric, seconds] of Object.entries(bestEfforts(an.cumulative))) {
          const best = await one<{ s: number | null }>(tx, sql`SELECT min(seconds)::int AS s FROM ${run.records} records WHERE user_id = ${userId} AND metric = ${metric} AND official`);
          if (best?.s != null && seconds >= best.s) continue;
          const official = avgHr !== null;
          await tx.execute(sql`INSERT INTO records (id, user_id, metric, seconds, activity_id, official, achieved_at) VALUES (${uuidv7()}, ${userId}, ${metric}, ${seconds}, ${a.id}, ${official}, ${ended.toISOString()})`);
          records.push({ metrica: metric, segundos: seconds, oficial: official, antes: best?.s ?? null });
          if (official && best?.s != null && earnsPoints) gained += await this.points.award(tx, userId, 'recorde', `${a.id}:${metric}`);
        }
        const improved = records.filter((r) => r.oficial && r.antes !== null);
        if (improved.length) {
          const r = improved.sort((x, y) => RECORD_DISTANCES[y.metrica]! - RECORD_DISTANCES[x.metrica]!)[0]!;
          await this.notify.send(tx, userId, { kind: 'recorde', title: 'Recorde pessoal confirmado', body: `${r.metrica.replace('k', ' km')} · ${mmss(r.segundos)} validado`, link: `/actividade?id=${a.id}` });
        }
      }

      // Semana com 3 actividades (RW1).
      if (earnsPoints) {
        const ws = weekStart(day);
        const c = await one<{ n: number }>(tx, sql`SELECT count(*)::int AS n FROM ${run.activities} activities WHERE user_id = ${userId} AND status = 'valida' AND day >= ${ws} AND day < ${ws}::date + 7`);
        if ((c?.n ?? 0) >= 3) gained += await this.points.award(tx, userId, 'semana3', ws);
      }

      // Território (TE1 a TE4).
      let territorio: unknown = null;
      if (an) {
        if (status !== 'valida') territorio = { conquistado: false, motivo: 'EM_REVISAO', mensagem: 'A actividade está em revisão: não conta para território até ser validada.' };
        else {
          const t = await this.territory.claim(tx, userId, a.id, pts, ended);
          territorio = t;
          if (t.conquistado && earnsPoints) gained += await this.points.award(tx, userId, 'territorio', a.id);
        }
      }

      // Estafetas: a distância válida conta para a equipa (ES4).
      if (status === 'valida' && an) await this.relays.afterActivity(tx, userId, started);

      // Sombra: diferença no fim, metro a metro (SH3).
      let sombra: unknown = null;
      if (target?.track && an) {
        const d = Math.min(an.distanceM, target.distance_m);
        const mine = timeAtDistance(an.cumulative, d);
        const theirCum = analyseTrack(target.track, 'corrida').cumulative;
        const theirs = timeAtDistance(theirCum, d);
        // Tempo de cada km dos dois (SH3 · quilómetro a quilómetro) e a data da sombra.
        const kms = (cum: typeof theirCum) => {
          const out: number[] = [];
          let prev = 0;
          for (let k = 1000; k <= d; k += 1000) {
            const t = timeAtDistance(cum, k);
            if (t == null) break;
            out.push(Math.round(t - prev));
            prev = t;
          }
          return out;
        };
        if (mine !== null && theirs !== null) sombra = { actividadeId: a.sombraDe, distanciaM: d, tempoS: Math.round(mine), sombraS: Math.round(theirs), diferencaS: Math.round(theirs - mine), venceu: mine < theirs, kmEu: kms(an.cumulative), kmSombra: kms(theirCum), sombraEm: target.started_at };
        await tx.execute(sql`UPDATE activities SET shadow = ${JSON.stringify(sombra)}::jsonb WHERE id = ${a.id}`);
      }

      const conquistas = await this.checkAchievements(tx, userId, u.week_goal, day);
      return { territorio, recordes: records, pontosGanhos: gained, sombra, conquistas };
    });
    return { ...(await this.get(userId, a.id)), ...out };
  }

  /** Conquistas novas (RW2): quadrados com o número, nunca medalhas. */
  private async checkAchievements(tx: Tx, userId: string, weekGoal: number, today: string) {
    const facts = await this.achievementFacts(tx, userId, weekGoal, today);
    const got: string[] = [];
    for (const a of ACHIEVEMENTS) {
      if (!a.test(facts)) continue;
      const r = await tx.execute(sql`INSERT INTO achievements (user_id, code) VALUES (${userId}, ${a.code}) ON CONFLICT DO NOTHING RETURNING code`);
      if ((Array.isArray(r) ? r.length : (r as { rows: unknown[] }).rows.length) > 0) got.push(a.code);
    }
    return got;
  }

  private async achievementFacts(tx: Exec, userId: string, weekGoal: number, today?: string) {
    const s = await one<{ runs: number; km: number; races: number; terr: number; prs: number }>(tx, sql`
      SELECT (SELECT count(*) FROM activities WHERE user_id = ${userId} AND sport = 'corrida')::int AS runs,
             (SELECT coalesce(sum(valid_distance_m), 0) FROM ${run.activities} activities WHERE user_id = ${userId})::float / 1000 AS km,
             (SELECT count(*) FROM race_entries WHERE user_id = ${userId} AND time_s IS NOT NULL)::int AS races,
             (SELECT count(*) FROM ${run.claims} territory_claims WHERE user_id = ${userId})::int AS terr,
             (SELECT count(*) FROM ${run.records} records WHERE user_id = ${userId} AND official AND activity_id IS NOT NULL)::int AS prs`);
    const days = (await rows<{ day: string }>(tx, sql`SELECT DISTINCT day::text AS day FROM ${run.activities} activities WHERE user_id = ${userId}`)).map((d) => d.day);
    if (today) return { ...s!, streak: weekStreak(days, weekGoal, today) };
    // A marca por consistência mantém-se válida depois de uma pausa nas corridas.
    const counts = new Map<string, number>();
    for (const day of days) {
      const week = weekStart(day);
      counts.set(week, (counts.get(week) ?? 0) + 1);
    }
    let last = '', length = 0, streak = 0;
    for (const week of [...counts.keys()].sort()) {
      if (counts.get(week)! < weekGoal) continue;
      length = last && addDays(last, 7) === week ? length + 1 : 1;
      last = week;
      streak = Math.max(streak, length);
    }
    return { ...s!, streak };
  }

  private async load(ex: Exec, id: string) {
    const a = await one<ActivityRow>(ex, sql`SELECT *, day::text AS day FROM ${run.activities} activities WHERE id = ${id}`);
    if (!a) throw notFound('Actividade');
    return a;
  }

  /** Detalhe (MO2). Para outras pessoas, o percurso perde os pontos da zona privada do dono (RN-T12). */
  async get(viewerId: string, id: string) {
    const ex = this.database.db;
    const a = await this.load(ex, id);
    const rel = await relation(ex, viewerId, a.user_id);
    if (!canSee(rel, a.visibility)) throw notFound('Actividade');
    let track = a.track;
    if (track && !rel.self) {
      const owner = await getUser(ex, a.user_id);
      const z = privacyOf(owner).zonaPrivada ? await one<{ lat: number; lng: number; radius_m: number }>(ex, sql`SELECT lat, lng, radius_m FROM private_zones WHERE user_id = ${a.user_id}`) : null;
      track = trimPrivate(track, z ? { lat: z.lat, lng: z.lng, radiusM: z.radius_m } : null);
    }
    // Uma corrida antiga pode ter sido comparada com outra modalidade.
    const shadowId = (a.shadow as { actividadeId?: string } | null)?.actividadeId;
    const reference = shadowId ? await one<{ user_id: string; visibility: string }>(ex, sql`SELECT user_id, visibility FROM ${run.activities} activities WHERE id = ${shadowId}`) : null;
    const visibleShadow = reference && canSee(await relation(ex, viewerId, reference.user_id), reference.visibility);
    const claps = await one<{ n: number; me: boolean }>(ex, sql`SELECT count(*)::int AS n, bool_or(user_id = ${viewerId}) AS me FROM claps WHERE activity_id = ${id}`);
    return {
      id: a.id,
      atletaId: a.user_id,
      desporto: a.sport,
      inicio: new Date(a.started_at).toISOString(),
      fim: new Date(a.ended_at).toISOString(),
      tempoMovimentoS: a.moving_s,
      distanciaM: a.distance_m,
      distanciaValidaM: a.valid_distance_m,
      ritmoSKm: a.distance_m ? Math.round(a.moving_s / (a.distance_m / 1000)) : null,
      fcMedia: a.avg_hr,
      estado: a.status,
      visibilidade: a.visibility,
      troçosInvalidos: a.flags,
      parciais: a.splits,
      percurso: track?.map((p) => [p[0], p[1]]) ?? null,
      sombra: visibleShadow ? a.shadow : null,
      aplausos: { total: claps?.n ?? 0, meu: !!claps?.me },
      contaPara: { sequencia: true, rankings: a.status === 'valida', territorio: a.status === 'valida', recompensas: a.status === 'valida' },
    };
  }

  async list(userId: string, limit = 30) {
    return rows(this.database.db, sql`
      SELECT id, sport AS desporto, started_at AS inicio, moving_s AS "tempoMovimentoS", distance_m AS "distanciaM", status AS estado,
             EXISTS (SELECT 1 FROM ${run.records} r WHERE r.activity_id = a.id AND r.official) AS recorde
      FROM ${run.activities} a WHERE user_id = ${userId} ORDER BY started_at DESC LIMIT ${limit}`);
  }

  /** FU14: pedir revisão de troços marcados. A equipa MUNTU responde em 48 h. */
  async requestReview(userId: string, id: string) {
    return this.database.tx(async (tx) => {
      const a = await this.load(tx, id);
      if (a.user_id !== userId) throw forbidden();
      if (a.status !== 'revisao') throw new DomainError('SEM_REVISAO', 'Esta actividade não tem troços em revisão.', 409);
      await tx.execute(sql`UPDATE activities SET status = 'em_analise', review_requested_at = ${this.clock.now().toISOString()} WHERE id = ${id}`);
      return { estado: 'em_analise', respostaAte: new Date(this.clock.now().getTime() + 48 * 3600_000).toISOString() };
    });
  }

  /** SH1/SH2: série tempo-distância para correr contra uma sombra. */
  async shadow(viewerId: string, id: string, distanceM?: number) {
    const a = await this.load(this.database.db, id);
    const rel = await relation(this.database.db, viewerId, a.user_id);
    if (!canSee(rel, a.visibility) || !a.track) throw notFound('Sombra');
    const an = analyseTrack(a.track, a.sport);
    const upTo = Math.min(distanceM ?? an.distanceM, an.distanceM);
    return { actividadeId: id, distanciaM: upTo, tempoS: Math.round(timeAtDistance(an.cumulative, upTo) ?? an.elapsedS), serie: shadowSeries(an.cumulative, upTo) };
  }

  /** SH1 · "O meu melhor": a actividade da melhor marca nessa distância. */
  async bestShadow(userId: string, metric: string) {
    const r = await one<{ activity_id: string }>(this.database.db, sql`
      SELECT activity_id FROM ${run.records} records WHERE user_id = ${userId} AND metric = ${metric} AND activity_id IS NOT NULL ORDER BY seconds LIMIT 1`);
    if (!r) throw new DomainError('SEM_MARCA', 'Ainda não tens uma marca gravada nesta distância.', 404);
    return this.shadow(userId, r.activity_id, RECORD_DISTANCES[metric]);
  }

  async clap(userId: string, id: string, on: boolean) {
    const ex = this.database.db;
    const a = await this.load(ex, id);
    if (!canSee(await relation(ex, userId, a.user_id), a.visibility)) throw notFound('Actividade');
    if (on) await ex.execute(sql`INSERT INTO claps (activity_id, user_id) VALUES (${id}, ${userId}) ON CONFLICT DO NOTHING`);
    else await ex.execute(sql`DELETE FROM claps WHERE activity_id = ${id} AND user_id = ${userId}`);
    const c = await one<{ n: number }>(ex, sql`SELECT count(*)::int AS n FROM claps WHERE activity_id = ${id}`);
    return { total: c?.n ?? 0, meu: on };
  }

  /** MO3 · Evolução: km por semana (8 semanas), corridas e marcas. */
  async evolution(userId: string, period: 'semana' | 'mes' | 'ano' = 'semana') {
    const ex = this.database.db;
    const today = luandaDate(this.clock.now());
    // Mês: 12 meses; ano: 5 anos (MO3 · Semana · Mês · Ano).
    let periodo: { rotulos: string[]; km: number[] } | null = null;
    if (period !== 'semana') {
      const unit = period === 'mes' ? 'month' : 'year';
      const n = period === 'mes' ? 12 : 5;
      const got = await rows<{ p: string; km: number }>(ex, sql`
        SELECT to_char(date_trunc(${unit}, day), 'YYYY-MM') AS p, sum(valid_distance_m)::float / 1000 AS km
        FROM ${run.activities} activities WHERE user_id = ${userId} AND day > ${today}::date - ${period === 'mes' ? 366 : 1830} GROUP BY 1`);
      const m = new Map(got.map((g) => [g.p, g.km]));
      const [y0, m0] = today.split('-').map(Number) as [number, number];
      const keys = Array.from({ length: n }, (_, i) => (period === 'mes' ? new Date(Date.UTC(y0, m0 - 1 - (n - 1 - i), 1)) : new Date(Date.UTC(y0 - (n - 1 - i), 0, 1))).toISOString().slice(0, 7));
      const MES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
      periodo = { rotulos: keys.map((k) => (period === 'mes' ? MES[Number(k.slice(5)) - 1]! : k.slice(0, 4))), km: keys.map((k) => Math.round((m.get(k) ?? 0) * 10) / 10) };
    }
    const ws = weekStart(today);
    const weeks = await rows<{ w: string; km: number }>(ex, sql`
      SELECT date_trunc('week', day)::date::text AS w, sum(valid_distance_m)::float / 1000 AS km
      FROM ${run.activities} activities WHERE user_id = ${userId} AND day >= ${ws}::date - 49 GROUP BY 1`);
    const byWeek = new Map(weeks.map((w) => [w.w, w.km]));
    const series = Array.from({ length: 8 }, (_, i) => {
      const d = new Date(`${ws}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() - (7 - i) * 7);
      return Math.round((byWeek.get(d.toISOString().slice(0, 10)) ?? 0) * 10) / 10;
    });
    const avg = series.slice(0, 7).reduce((a, b) => a + b, 0) / 7;
    const u = await getUser(ex, userId);
    const days = (await rows<{ day: string }>(ex, sql`SELECT DISTINCT day::text AS day FROM ${run.activities} activities WHERE user_id = ${userId}`)).map((d) => d.day);
    const recs = await rows<{ metric: string; seconds: number; at: string }>(ex, sql`
      SELECT DISTINCT ON (metric) metric, seconds, achieved_at AS at FROM ${run.records} records WHERE user_id = ${userId} ORDER BY metric, seconds`);
    // Recuperação (MO7, N2 "pronta 78/100"): carga desta semana contra a média das anteriores com km.
    const past = series.slice(0, 7).filter((x) => x > 0);
    const base = past.length ? past.reduce((a, b) => a + b, 0) / past.length : 0;
    const ratio = base ? series[7]! / base : 0;
    const recovery = Math.round(Math.max(35, Math.min(95, 90 - Math.max(0, ratio - 1) * 60)));
    const runs = await one<{ n: number }>(ex, sql`SELECT count(*)::int AS n FROM ${run.activities} activities WHERE user_id = ${userId} AND day BETWEEN ${ws}::date AND ${today}::date`);
    return {
      kmPorSemana: series,
      estaSemanaKm: series[7],
      recuperacao: recovery,
      periodo,
      corridasSemana: runs?.n ?? 0,
      vsMediaPct: avg ? Math.round(((series[7]! - avg) / avg) * 100) : null,
      semanasSeguidas: weekStreak(days, u.week_goal, today),
      marcas: recs.map((r) => ({ metrica: r.metric, segundos: r.seconds, data: r.at })),
    };
  }

  async achievements(userId: string) {
    const got = new Map((await rows<{ code: string; at: string }>(this.database.db, sql`SELECT code, achieved_at AS at FROM achievements WHERE user_id = ${userId}`)).map((r) => [r.code, r.at]));
    // Conquistas anteriores podiam somar outros desportos. Revalidar apenas contas mistas.
    const mixed = await one(this.database.db, sql`SELECT 1 FROM activities WHERE user_id = ${userId} AND sport <> 'corrida' LIMIT 1`);
    const facts = mixed ? await this.achievementFacts(this.database.db, userId, (await getUser(this.database.db, userId)).week_goal) : null;
    const lista = ACHIEVEMENTS.map((a) => {
      const feita = got.has(a.code) && (!facts || a.test(facts));
      return { codigo: a.code, numero: a.n, titulo: a.title, categoria: a.cat, feita, quando: feita ? got.get(a.code) : null };
    });
    return { feitas: lista.filter((a) => a.feita).length, total: lista.length, lista };
  }
}
