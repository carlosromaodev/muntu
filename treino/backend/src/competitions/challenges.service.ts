import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { run } from '../db/running.js';
import { Clock, luandaMonth } from '../common/clock.js';
import { DomainError, forbidden, notFound } from '../common/errors.js';
import { uuidv7 } from '../common/ids.js';
import { DATABASE, one, rows, type Database, type Exec } from '../db/database.js';
import { NotifyService } from '../core/notify.service.js';
import { RECORD_DISTANCES } from '../domain/geo.js';
import { chaseChance, chaseSuggestion, riegel } from '../domain/rules.js';
import { getUser, rankingName } from '../profile/people.js';

/** Chase e rankings. */
@Injectable()
export class ChallengesService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly clock: Clock,
    private readonly notify: NotifyService,
  ) {}

  /** Tempo previsto numa distância a partir da melhor marca (oficial ou declarada) mais próxima. */
  private async predicted(ex: Exec, userId: string, distanceM: number): Promise<number | null> {
    const recs = await rows<{ metric: string; s: number }>(ex, sql`SELECT metric, min(seconds)::int AS s FROM ${run.records} records WHERE user_id = ${userId} GROUP BY metric`);
    if (!recs.length) return null;
    const best = recs.map((r) => ({ d: RECORD_DISTANCES[r.metric]!, s: r.s })).sort((a, b) => Math.abs(Math.log(a.d / distanceM)) - Math.abs(Math.log(b.d / distanceM)))[0]!;
    return Math.round(riegel(best.s, best.d, distanceM));
  }

  /** CH1 · Papéis e vantagem sugerida: quem é mais rápido persegue. */
  async chaseSuggest(userId: string, otherId: string, distanceM: number) {
    const ex = this.database.db;
    const [me, other] = [await getUser(ex, userId), await getUser(ex, otherId)];
    const tMe = await this.predicted(ex, userId, distanceM);
    const tOther = await this.predicted(ex, otherId, distanceM);
    if (tMe === null || tOther === null) throw new DomainError('SEM_MARCAS', 'Para equilibrar o Chase os dois precisam de uma marca (pode ser a declarada no registo).', 409);
    const iChase = tMe <= tOther;
    const chaser = iChase ? { id: userId, t: tMe } : { id: otherId, t: tOther };
    const runner = iChase ? { id: otherId, t: tOther } : { id: userId, t: tMe };
    return {
      perseguidor: { atletaId: chaser.id, nome: rankingName(chaser.id === userId ? me : other, userId), previstoS: chaser.t },
      perseguido: { atletaId: runner.id, nome: rankingName(runner.id === userId ? me : other, userId), previstoS: runner.t },
      distanciaM: distanceM,
      ...chaseSuggestion(chaser.t, runner.t, distanceM),
    };
  }

  async chaseCreate(userId: string, b: { adversarioId: string; distanciaM: number; vantagem: { tipo: 'tempo' | 'distancia'; valor: number } }) {
    const s = await this.chaseSuggest(userId, b.adversarioId, b.distanciaM);
    const headS = b.vantagem.tipo === 'tempo' ? b.vantagem.valor : b.vantagem.valor * (s.perseguido.previstoS / b.distanciaM);
    const chance = chaseChance(s.perseguidor.previstoS, s.perseguido.previstoS, headS);
    const id = uuidv7();
    await this.database.tx(async (tx) => {
      await tx.execute(sql`
        INSERT INTO chases (id, chaser_id, runner_id, distance_m, head_start_s, head_start_m, win_chance, status)
        VALUES (${id}, ${s.perseguidor.atletaId}, ${s.perseguido.atletaId}, ${b.distanciaM}, ${b.vantagem.tipo === 'tempo' ? b.vantagem.valor : null}, ${b.vantagem.tipo === 'distancia' ? b.vantagem.valor : null}, ${chance}, 'enviado')`);
      const me = await getUser(tx, userId);
      await this.notify.send(tx, b.adversarioId, { kind: 'chase', actorId: userId, title: `${me.name.split(' ')[0]} desafiou-te para um Chase`, body: `${b.distanciaM / 1000} km`, link: `/chase?id=${id}` });
    });
    return { id, estado: 'enviado', hipotesePerseguidor: Math.round(chance * 100) / 100 };
  }

  async chaseRespond(userId: string, id: string, accept: boolean) {
    const c = await one<{ chaser_id: string; runner_id: string; status: string }>(this.database.db, sql`SELECT chaser_id, runner_id, status FROM chases WHERE id = ${id}`);
    if (!c) throw notFound('Chase');
    if (![c.chaser_id, c.runner_id].includes(userId)) throw forbidden();
    if (c.status !== 'enviado') throw new DomainError('JA_RESPONDIDO', 'Este desafio já foi respondido.', 409);
    await this.database.db.execute(sql`UPDATE chases SET status = ${accept ? 'aceite' : 'recusado'} WHERE id = ${id}`);
    return { id, estado: accept ? 'aceite' : 'recusado' };
  }

  /** Quem entra num ranking: membros activos do grupo, ou tu e os teus amigos. */
  private async population(ex: Exec, viewerId: string, groupId?: string): Promise<string[]> {
    if (groupId) {
      const m = await one(ex, sql`SELECT 1 FROM ${run.members} group_members WHERE group_id = ${groupId} AND user_id = ${viewerId} AND status = 'activo'`);
      if (!m) throw forbidden('Só os membros vêem o ranking do grupo.');
      return (await rows<{ user_id: string }>(ex, sql`SELECT user_id FROM ${run.members} group_members WHERE group_id = ${groupId} AND status = 'activo'`)).map((r) => r.user_id);
    }
    const f = await rows<{ id: string }>(ex, sql`
      SELECT a.followee_id AS id FROM follows a JOIN follows b ON b.follower_id = a.followee_id AND b.followee_id = a.follower_id WHERE a.follower_id = ${viewerId}`);
    return [viewerId, ...f.map((x) => x.id)];
  }

  /**
   * RK1 · Classificações múltiplas: tempo, consistência, evolução e equipa. Na
   * evolução conta quanto cada um melhorou, não quem é mais rápido (RN-T40).
   */
  async rankings(viewerId: string, q: { tipo: 'tempo' | 'consistencia' | 'evolucao' | 'equipa'; grupoId?: string; mes?: string; metrica?: string }) {
    const ex = this.database.db;
    const month = q.mes ?? luandaMonth(this.clock.now());
    const from = `${month}-01`;
    const people = await this.population(ex, viewerId, q.grupoId);
    const ids = `{${people.join(',')}}`;
    const metric = q.metrica ?? '10k';
    type Row = { atletaId: string; valor: number; detalhe: string };
    let list: Row[] = [];
    if (q.tipo === 'tempo') {
      const r = await rows<{ user_id: string; s: number }>(ex, sql`
        SELECT user_id, min(seconds)::int AS s FROM ${run.records} records WHERE user_id = ANY(${ids}::uuid[]) AND metric = ${metric} AND official
          AND achieved_at >= ${from}::date AND achieved_at < (${from}::date + interval '1 month') GROUP BY user_id ORDER BY s`);
      list = r.map((x) => ({ atletaId: x.user_id, valor: x.s, detalhe: `${metric.replace('k', ' km')}` }));
    } else if (q.tipo === 'consistencia') {
      const r = await rows<{ user_id: string; n: number; d: number }>(ex, sql`
        SELECT user_id, count(*)::int AS n, count(DISTINCT day)::int AS d FROM ${run.activities} activities WHERE user_id = ANY(${ids}::uuid[])
          AND day >= ${from}::date AND day < (${from}::date + interval '1 month') GROUP BY user_id ORDER BY d DESC, n DESC`);
      list = r.map((x) => ({ atletaId: x.user_id, valor: x.d, detalhe: `${x.n} ${x.n === 1 ? 'corrida' : 'corridas'}` }));
    } else if (q.tipo === 'evolucao') {
      const r = await rows<{ user_id: string; before: number | null; first_in: number; best_in: number }>(ex, sql`
        SELECT user_id,
          (SELECT min(seconds) FROM ${run.records} p WHERE p.user_id = r.user_id AND p.metric = ${metric} AND p.achieved_at < ${from}::date)::int AS before,
          (array_agg(seconds ORDER BY achieved_at))[1]::int AS first_in,
          min(seconds)::int AS best_in
        FROM ${run.records} r WHERE user_id = ANY(${ids}::uuid[]) AND metric = ${metric}
          AND achieved_at >= ${from}::date AND achieved_at < (${from}::date + interval '1 month') GROUP BY user_id`);
      list = r
        .map((x) => {
          const base = x.before ?? x.first_in;
          return { atletaId: x.user_id, valor: Math.round(((x.best_in - base) / base) * 1000) / 10, detalhe: `${fmt(base)} → ${fmt(x.best_in)}` };
        })
        .sort((a, b) => a.valor - b.valor);
    } else {
      const r = await rows<{ user_id: string; m: number }>(ex, sql`
        SELECT rm.user_id, coalesce(sum(a.valid_distance_m), 0)::int AS m FROM relay_members rm JOIN relays rl ON rl.id = rm.relay_id
        JOIN ${run.activities} a ON a.user_id = rm.user_id AND a.status = 'valida' AND a.started_at BETWEEN rl.starts_at AND rl.deadline
        WHERE rm.user_id = ANY(${ids}::uuid[]) AND a.day >= ${from}::date AND a.day < (${from}::date + interval '1 month')
        GROUP BY rm.user_id ORDER BY m DESC`);
      list = r.map((x) => ({ atletaId: x.user_id, valor: Math.round(x.m / 100) / 10, detalhe: 'km em estafetas' }));
    }
    const out = [];
    for (const [i, x] of list.entries()) {
      const u = await getUser(ex, x.atletaId);
      out.push({ pos: i + 1, ...x, nome: rankingName(u, viewerId), eu: x.atletaId === viewerId });
    }
    return { tipo: q.tipo, mes: month, metrica: metric, lista: out };
  }
  /** CH1 · Os meus Chase (enviados e recebidos). */
  async chaseList(userId: string) {
    const list = await rows<{ id: string; chaser_id: string; runner_id: string; distance_m: number; head_start_s: number | null; head_start_m: number | null; win_chance: number; status: string; created_at: string }>(this.database.db, sql`
      SELECT * FROM chases WHERE chaser_id = ${userId} OR runner_id = ${userId} ORDER BY created_at DESC LIMIT 30`);
    const out = [];
    for (const c of list) {
      const otherId = c.chaser_id === userId ? c.runner_id : c.chaser_id;
      const other = await getUser(this.database.db, otherId);
      out.push({
        id: c.id,
        adversario: { atletaId: otherId, nome: rankingName(other, userId), cor: other.color },
        papel: c.chaser_id === userId ? 'perseguidor' : 'perseguido',
        distanciaM: c.distance_m,
        vantagem: c.head_start_s != null ? { tipo: 'tempo', valor: c.head_start_s } : { tipo: 'distancia', valor: c.head_start_m },
        hipotesePerseguidor: Math.round(c.win_chance * 100) / 100,
        estado: c.status,
        criado: new Date(c.created_at).toISOString(),
      });
    }
    return out;
  }
}

const fmt = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')
}`);
