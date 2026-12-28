import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { run } from '../db/running.js';
import { Clock, luandaDate, luandaInstant } from '../common/clock.js';
import { DomainError, forbidden, notFound } from '../common/errors.js';
import { uuidv7 } from '../common/ids.js';
import { DATABASE, one, rows, type Database, type Exec } from '../db/database.js';
import { NotifyService } from '../core/notify.service.js';
import { OutboxService } from '../core/outbox.service.js';
import { PointsService } from '../core/points.service.js';
import { analyseTrack, timeAtDistance, type Pt } from '../domain/geo.js';
import { inCategory, raceMoments } from '../domain/rules.js';
import { LiveHub } from '../live/live.hub.js';
import { getUser, privacyOf, rankingName, relation } from '../profile/people.js';

type Race = { id: string; organizer_id: string; name: string; distance_m: number; opens_at: Date | string; closes_at: Date | string; capacity: number | null; categories: string[]; group_id: string | null };

/** Métrica de marca pessoal que corresponde à distância da corrida, se houver. */
const metricOf = (m: number) => ({ 1000: '1k', 5000: '5k', 10000: '10k', 21097: '21k', 42195: '42k' })[m] ?? null;

@Injectable()
export class RacesService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly clock: Clock,
    private readonly points: PointsService,
    private readonly notify: NotifyService,
    private readonly outbox: OutboxService,
    private readonly live: LiveHub,
  ) {}

  private async load(ex: Exec, id: string) {
    const r = await one<Race>(ex, sql`SELECT * FROM ${run.races} races WHERE id = ${id}`);
    if (!r) throw notFound('Corrida');
    return r;
  }

  /** RC1/RC2 · Criar uma corrida assíncrona: janela de tempo, distância, vagas e categorias. */
  async create(userId: string, b: { nome: string; distanciaM: number; abre: string; fecha: string; vagas?: number; categorias?: string[]; grupoId?: string }) {
    if (b.grupoId && !(await one(this.database.db, sql`SELECT 1 FROM ${run.members} group_members WHERE group_id = ${b.grupoId} AND user_id = ${userId} AND status = 'activo'`))) {
      throw forbidden('Só membros do grupo podem criar uma corrida para o grupo.');
    }
    const opens = new Date(b.abre);
    const closes = new Date(b.fecha);
    if (closes <= opens) throw new DomainError('JANELA_INVALIDA', 'A corrida tem de fechar depois de abrir.');
    if (closes.getTime() - opens.getTime() > 14 * 86_400_000) throw new DomainError('JANELA_INVALIDA', 'Uma corrida assíncrona dura no máximo 14 dias.');
    if (closes <= this.clock.now()) throw new DomainError('JANELA_INVALIDA', 'A corrida tem de fechar no futuro.');
    const id = uuidv7();
    await this.database.db.execute(sql`
      INSERT INTO races (id, organizer_id, name, distance_m, opens_at, closes_at, capacity, categories, group_id)
      VALUES (${id}, ${userId}, ${b.nome}, ${b.distanciaM}, ${opens.toISOString()}, ${closes.toISOString()}, ${b.vagas ?? null}, ${`{${(b.categorias ?? ['geral']).join(',')}}`}::text[], ${b.grupoId ?? null})`);
    await this.enroll(userId, id);
    return this.get(userId, id);
  }

  /** RC3 · Página da corrida. */
  async get(viewerId: string, id: string) {
    const ex = this.database.db;
    const r = await this.load(ex, id);
    const c = await one<{ n: number; done: number }>(ex, sql`SELECT count(*)::int AS n, count(time_s)::int AS done FROM race_entries WHERE race_id = ${id}`);
    const me = await one<{ time_s: number | null }>(ex, sql`SELECT time_s FROM race_entries WHERE race_id = ${id} AND user_id = ${viewerId}`);
    const org = await getUser(ex, r.organizer_id);
    const metric = metricOf(r.distance_m);
    const pb = metric ? await one<{ s: number | null }>(ex, sql`SELECT min(seconds)::int AS s FROM ${run.records} records WHERE user_id = ${viewerId} AND metric = ${metric}`) : null;
    const now = this.clock.now().getTime();
    const opens = new Date(r.opens_at).getTime();
    const closes = new Date(r.closes_at).getTime();
    return {
      id: r.id,
      nome: r.name,
      organizador: rankingName(org, viewerId),
      tipo: 'assincrona',
      distanciaM: r.distance_m,
      abre: new Date(opens).toISOString(),
      fecha: new Date(closes).toISOString(),
      estado: now < opens ? 'por_abrir' : now < closes ? 'aberta' : 'terminada',
      segundosParaFechar: Math.max(0, Math.round((closes - now) / 1000)),
      inscritos: c!.n,
      vagas: r.capacity,
      jaCorreram: c!.done,
      categorias: r.categories,
      inscrito: !!me,
      jaCorri: me?.time_s != null,
      minhaMarcaS: pb?.s ?? null,
      regras: ['Uma tentativa. Começa quando carregares em iniciar.', 'Conta só o percurso com GPS validado.'],
    };
  }

  /** Inscrever. Lembrete às 08:00 do dia em que fecha para quem ainda não correu (RC4). */
  async enroll(userId: string, id: string) {
    return this.database.tx(async (tx) => {
      const r = await this.load(tx, id);
      const now = this.clock.now();
      if (new Date(r.closes_at) <= now) throw new DomainError('CORRIDA_TERMINADA', 'Esta corrida já terminou.', 409);
      if (r.group_id) {
        const m = await one(tx, sql`SELECT 1 FROM ${run.members} group_members WHERE group_id = ${r.group_id} AND user_id = ${userId} AND status = 'activo'`);
        if (!m) throw forbidden('Esta corrida é só para os membros do grupo.');
      }
      if (r.capacity) {
        const c = await one<{ n: number }>(tx, sql`SELECT count(*)::int AS n FROM race_entries WHERE race_id = ${id}`);
        if (c!.n >= r.capacity) throw new DomainError('SEM_VAGAS', 'A corrida está cheia.', 409);
      }
      await tx.execute(sql`INSERT INTO race_entries (race_id, user_id, enrolled_at) VALUES (${id}, ${userId}, ${now.toISOString()}) ON CONFLICT DO NOTHING`);
      const remindAt = luandaInstant(luandaDate(new Date(r.closes_at)), 8);
      if (remindAt > now && remindAt < new Date(r.closes_at))
        await this.outbox.enqueue(tx, 'push', userId, 'lembrete_corrida', { raceId: id, nome: r.name, soSeNaoCorreu: true }, { sendAfter: remindAt, dedupeKey: `lembrete:${id}:${userId}` });
      return { inscrito: true };
    });
  }

  /**
   * Submeter a tentativa: uma actividade de corrida válida, começada dentro da
   * janela e com pelo menos a distância da corrida. Uma só tentativa (RN-T30, RN-T31).
   */
  async attempt(userId: string, id: string, activityId: string) {
    const res = await this.database.tx(async (tx) => {
      const r = await this.load(tx, id);
      const e = await one<{ activity_id: string | null }>(tx, sql`SELECT activity_id FROM race_entries WHERE race_id = ${id} AND user_id = ${userId} FOR UPDATE`);
      if (!e) throw new DomainError('NAO_INSCRITO', 'Inscreve-te antes de correr.', 409);
      if (e.activity_id) throw new DomainError('TENTATIVA_USADA', 'Já usaste a tua tentativa nesta corrida.', 409);
      const a = await one<{ user_id: string; sport: string; status: string; started_at: Date | string; track: Pt[] | null }>(tx, sql`SELECT user_id, sport, status, started_at, track FROM ${run.activities} activities WHERE id = ${activityId}`);
      if (!a || a.user_id !== userId) throw notFound('Actividade');
      if (a.sport !== 'corrida' || !a.track) throw new DomainError('ACTIVIDADE_INVALIDA', 'Só conta uma corrida gravada com GPS.', 409);
      if (a.status !== 'valida') throw new DomainError('GPS_NAO_VALIDADO', 'A corrida tem troços em revisão: não conta até ser validada.', 409);
      const started = new Date(a.started_at);
      if (started < new Date(r.opens_at) || started > new Date(r.closes_at)) throw new DomainError('FORA_DA_JANELA', 'A corrida tem de começar dentro da janela da competição.', 409);
      const an = analyseTrack(a.track, 'corrida');
      const t = timeAtDistance(an.cumulative, r.distance_m);
      if (t === null) throw new DomainError('DISTANCIA_CURTA', `Faltaram ${Math.round(r.distance_m - an.distanceM)} m para completar a distância.`, 409);
      const checkpoints = an.checkpoints.filter((_, i) => (i + 1) * 1000 <= r.distance_m);
      if (r.distance_m % 1000) checkpoints.push(Math.round(t));
      await tx.execute(sql`UPDATE race_entries SET activity_id = ${activityId}, time_s = ${Math.round(t)}, checkpoints = ${`{${checkpoints.join(',')}}`}::int[], finished_at = ${this.clock.now().toISOString()} WHERE race_id = ${id} AND user_id = ${userId}`);
      const pontos = await this.points.award(tx, userId, 'desafio', `corrida:${id}`);
      const pos = await one<{ n: number }>(tx, sql`SELECT count(*)::int + 1 AS n FROM race_entries WHERE race_id = ${id} AND time_s < ${Math.round(t)}`);
      return { tempoS: Math.round(t), posicao: pos!.n, pontosGanhos: pontos };
    });
    return res;
  }

  /** RC4 · Classificação por categoria; "amigos" mostra só quem segues e te segue. */
  async leaderboard(viewerId: string, id: string, categoria = 'geral') {
    const ex = this.database.db;
    const r = await this.load(ex, id);
    const year = new Date(r.opens_at).getUTCFullYear();
    const list = await rows<{ user_id: string; time_s: number; checkpoints: number[]; finished_at: string; name: string; privacy: object; sex: 'f' | 'm' | null; birth_year: number | null }>(ex, sql`
      SELECT e.user_id, e.time_s, e.checkpoints, e.finished_at, u.name, u.privacy, u.sex, u.birth_year
      FROM race_entries e JOIN users u ON u.id = e.user_id WHERE e.race_id = ${id} AND e.time_s IS NOT NULL ORDER BY e.time_s`);
    const out = [];
    for (const x of list) {
      if (categoria === 'amigos') {
        if (!(await relation(ex, viewerId, x.user_id)).friends) continue;
      } else if (!inCategory(categoria, { sex: x.sex, birthYear: x.birth_year }, year)) continue;
      out.push({ pos: out.length + 1, atletaId: x.user_id, nome: rankingName({ id: x.user_id, name: x.name, privacy: x.privacy }, viewerId), tempoS: x.time_s, eu: x.user_id === viewerId });
    }
    const pending = await one<{ n: number }>(ex, sql`SELECT count(*)::int AS n FROM race_entries WHERE race_id = ${id} AND time_s IS NULL`);
    const mine = list.find((x) => x.user_id === viewerId);
    const leader = list[0];
    const vsLeader = mine && leader && leader.user_id !== viewerId ? mine.checkpoints.map((t, i) => ({ km: i + 1, diferencaS: t - (leader.checkpoints[i] ?? t) })).filter((c) => c.km % 3 === 0) : [];
    return { categoria, lista: out, porCorrer: pending!.n, pontosDeControlo: vsLeader };
  }

  /** RC5 · Resultado e Race Moments. */
  async result(viewerId: string, id: string) {
    const ex = this.database.db;
    const r = await this.load(ex, id);
    const list = await rows<{ user_id: string; name: string; checkpoints: number[]; time_s: number }>(ex, sql`
      SELECT e.user_id, u.name, e.checkpoints, e.time_s FROM race_entries e JOIN users u ON u.id = e.user_id WHERE e.race_id = ${id} AND e.time_s IS NOT NULL ORDER BY e.time_s`);
    const pos = list.findIndex((x) => x.user_id === viewerId);
    if (pos < 0) throw new DomainError('SEM_RESULTADO', 'Ainda não correste esta corrida.', 404);
    const metric = metricOf(r.distance_m);
    const mine = list[pos]!;
    // A marca anterior à corrida: a melhor oficial sem contar com esta.
    const pb = metric ? await one<{ s: number | null }>(ex, sql`SELECT min(seconds)::int AS s FROM ${run.records} records WHERE user_id = ${viewerId} AND metric = ${metric} AND official AND (activity_id IS NULL OR activity_id NOT IN (SELECT activity_id FROM race_entries WHERE race_id = ${id} AND user_id = ${viewerId}))`) : null;
    return {
      posicao: pos + 1,
      de: list.length,
      tempoS: mine.time_s,
      recordePessoal: pb?.s != null && mine.time_s < pb.s,
      final: new Date(r.closes_at) <= this.clock.now(),
      momentos: raceMoments(list.map((x) => ({ userId: x.user_id, name: x.name, checkpoints: x.checkpoints })), viewerId, pb?.s ?? null),
    };
  }

  /** RL1 · Posição ao vivo, enviada pela app a cada poucos segundos. Só com localização ao vivo ligada (FU9). */
  async livePosition(userId: string, id: string, distanceM: number, timeS: number) {
    const ex = this.database.db;
    const r = await this.load(ex, id);
    const now = this.clock.now();
    if (now < new Date(r.opens_at) || now > new Date(r.closes_at)) throw new DomainError('CORRIDA_FECHADA', 'A corrida não está aberta.', 409);
    const e = await one(ex, sql`SELECT 1 FROM race_entries WHERE race_id = ${id} AND user_id = ${userId}`);
    if (!e) throw new DomainError('NAO_INSCRITO', 'Inscreve-te antes de correr.', 409);
    const u = await getUser(ex, userId);
    if (!privacyOf(u).localizacaoAoVivo) throw new DomainError('AO_VIVO_DESLIGADO', 'Liga a localização ao vivo em Privacidade para aparecer na corrida.', 409);
    this.live.update(id, { userId, name: rankingName(u, ''), distanceM, timeS, paceSKm: distanceM > 50 ? timeS / (distanceM / 1000) : null, at: now.getTime() });
    return this.liveBoard(userId, id);
  }

  /** Quem vê a corrida: só aparecem participantes com "Espectadores" ligado, e o próprio. */
  async liveBoard(viewerId: string, id: string) {
    await this.load(this.database.db, id);
    const board = this.live.board(id);
    const allowed = new Set<string>();
    for (const b of board) {
      const u = await getUser(this.database.db, b.userId);
      if (b.userId === viewerId || privacyOf(u).espectadores) allowed.add(b.userId);
    }
    return {
      corridaId: id,
      lista: board
        .filter((b) => allowed.has(b.userId))
        .map((b) => ({ pos: b.pos, atletaId: b.userId, nome: b.name, distanciaM: Math.round(b.distanceM), tempoS: Math.round(b.timeS), ritmoSKm: b.paceSKm ? Math.round(b.paceSKm) : null, diferencaS: b.gapS, eu: b.userId === viewerId })),
    };
  }

  /** Incentivos durante a corrida (RL1): curtos e só para quem aceita espectadores. */
  async cheer(userId: string, id: string, to: string, text: string) {
    return this.database.tx(async (tx) => {
      await this.load(tx, id);
      const target = await getUser(tx, to);
      if (!privacyOf(target).espectadores) throw new DomainError('SEM_ESPECTADORES', 'Esta pessoa não recebe incentivos durante a corrida.', 409);
      const from = await getUser(tx, userId);
      await tx.execute(sql`INSERT INTO race_cheers (id, race_id, from_id, to_id, text) VALUES (${uuidv7()}, ${id}, ${userId}, ${to}, ${text})`);
      this.live.cheer(id, rankingName(from, to), to, text);
      return { enviado: true };
    });
  }

  /** RC1 · As corridas que posso ver: abertas, por abrir e as que fecharam há menos de 14 dias. */
  async list(viewerId: string) {
    const now = this.clock.now().toISOString();
    const ids = await rows<{ id: string }>(this.database.db, sql`
      SELECT r.id FROM ${run.races} r
      WHERE r.closes_at > ${now}::timestamptz - interval '14 days'
        AND (r.group_id IS NULL OR EXISTS (SELECT 1 FROM ${run.members} m WHERE m.group_id = r.group_id AND m.user_id = ${viewerId} AND m.status = 'activo'))
      ORDER BY (r.closes_at < ${now}::timestamptz), r.closes_at
      LIMIT 30`);
    return Promise.all(ids.map((r) => this.get(viewerId, r.id)));
  }
}
