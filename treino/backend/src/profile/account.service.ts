import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { run } from '../db/running.js';
import { Clock, luandaDate } from '../common/clock.js';
import { conflict, DomainError, notFound } from '../common/errors.js';
import { DATABASE, one, rows, type Database } from '../db/database.js';
import { PointsService } from '../core/points.service.js';
import { blockedBetween } from '../moderation/moderation.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { getUser, relation } from './people.js';

/** Versão dos Termos e da Política de privacidade (TM1). */
export const TERMS_VERSION = '2026-11-01';
const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : null);
const n = (v: unknown) => Number(v ?? 0);
export type MediaKit = { aceita: boolean; pacotes: { t: string; s: string; valorKz: number }[]; publicoLuandaPct?: number; eventosAno?: number };
export type Emergency = { nome: string; telefone: string; relacao?: string; sos?: boolean; aoVivo?: boolean; paragem10?: boolean; sangue?: string | null };
export type Prefs = { lingua: 'pt' | 'en' | 'fr'; distancia: 'km' | 'mi'; ritmo: 'minkm' | 'kmh'; semana: 'segunda' | 'domingo' };
const PREFS: Prefs = { lingua: 'pt', distancia: 'km', ritmo: 'minkm', semana: 'segunda' };

/**
 * Conta e perfil público: termos, emergência, idioma e unidades, definições, apagar conta,
 * descarregar dados, media kit (PB0, PB1), perfil com estatísticas (N5, AP1), seguidores (SG1),
 * grupos (GL1).
 */
@Injectable()
export class AccountService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly clock: Clock,
    private readonly points: PointsService,
    private readonly wallet: WalletService,
  ) {}

  private get db() {
    return this.database.db;
  }

  /* ─────────────────────── termos, emergência, idioma ─────────────────────── */

  async acceptTerms(userId: string, version: string, age16: boolean) {
    if (version !== TERMS_VERSION) throw new DomainError('TERMOS_ANTIGOS', 'Os Termos mudaram. Lê a versão nova.', 409);
    if (!age16) throw new DomainError('IDADE', 'Tens de ter 16 anos ou mais.');
    await this.db.execute(sql`UPDATE users SET terms_version = ${version}, terms_at = ${this.clock.now().toISOString()} WHERE id = ${userId}`);
    return { versao: version, aceiteEm: this.clock.now().toISOString() };
  }

  async emergency(userId: string) {
    const u = await one<{ emergency: Emergency | null }>(this.db, sql`SELECT emergency FROM users WHERE id = ${userId}`);
    return u?.emergency ?? null;
  }
  async setEmergency(userId: string, e: Emergency) {
    const u = await one<{ phone: string }>(this.db, sql`SELECT phone FROM users WHERE id = ${userId}`);
    if (u?.phone === e.telefone) throw new DomainError('PEDIDO_INVALIDO', 'Indica o número de outra pessoa.');
    await this.db.execute(sql`UPDATE users SET emergency = ${JSON.stringify(e)}::jsonb WHERE id = ${userId}`);
    return e;
  }

  async prefs(userId: string): Promise<Prefs> {
    const u = await one<{ prefs: Partial<Prefs> }>(this.db, sql`SELECT prefs FROM users WHERE id = ${userId}`);
    return { ...PREFS, ...(u?.prefs ?? {}) };
  }
  async setPrefs(userId: string, p: Partial<Prefs>) {
    await this.db.execute(sql`UPDATE users SET prefs = prefs || ${JSON.stringify(p)}::jsonb WHERE id = ${userId}`);
    return this.prefs(userId);
  }
  async setDmFriendsOnly(userId: string, on: boolean) {
    await this.db.execute(sql`UPDATE users SET dm_friends_only = ${on} WHERE id = ${userId}`);
    return { soAmigos: on };
  }

  /** DF1 · Tudo o que as definições mostram, numa chamada. */
  async settings(userId: string) {
    const u = await getUser(this.db, userId);
    const x = await one<{ emergency: Emergency | null; prefs: Partial<Prefs>; dm_friends_only: boolean; notify: Record<string, boolean> }>(this.db, sql`SELECT emergency, prefs, dm_friends_only, notify FROM users WHERE id = ${userId}`);
    const bal = await this.wallet.balance(this.db, `u:${userId}`);
    const methods = await this.wallet.methods(userId);
    const notify = { max3: true, silencio: true, ...(x?.notify ?? {}) };
    return {
      nome: u.name,
      telefone: u.phone,
      bi: methods.bi,
      carteira: bal.disponivel,
      metodos: { express: methods.express.length, iban: methods.iban.length },
      emergencia: x?.emergency ? { nome: x.emergency.nome, telefone: x.emergency.telefone } : null,
      avisosLigados: Object.values(notify).filter(Boolean).length,
      preferencias: { ...PREFS, ...(x?.prefs ?? {}) },
      soAmigosEscrevem: !!x?.dm_friends_only,
      termos: { versao: TERMS_VERSION, aceite: (u as { terms_version?: string }).terms_version ?? null },
    };
  }

  /* ─────────────────────────── apagar conta (AC1, AC2) ─────────────────────────── */

  /** O que acontece se apagares a conta agora: dinheiro, desafios e grupos onde és admin. */
  async deletePreview(userId: string) {
    const bal = await this.wallet.balance(this.db, `u:${userId}`);
    const challenges = await rows<{ id: string; title: string; owner: boolean }>(this.db, sql`
      SELECT r.id, r.title, r.owner_id = ${userId} AS owner FROM ${run.rooms} r JOIN ${run.participants} m ON m.room_id = r.id AND m.user_id = ${userId}
      WHERE r.status IN ('rascunho', 'aberta') AND m.status IN ('convidado', 'aceite', 'inscrito', 'pago', 'pronto') AND r.kind <> 'cobranca'`);
    const admin = await rows<{ id: string; name: string; others: number }>(this.db, sql`
      SELECT g.id, g.name, (SELECT count(*)::int FROM group_members x WHERE x.group_id = g.id AND x.status = 'activo' AND x.role IN ('dono', 'admin') AND x.user_id <> ${userId}) AS others
      FROM ${run.groups} g JOIN group_members m ON m.group_id = g.id AND m.user_id = ${userId} AND m.role IN ('dono', 'admin') AND m.status = 'activo'`);
    const lastHeld = await one<{ t: string | null }>(this.db, sql`
      SELECT max(coalesce(r.starts_at, now()))::text AS t FROM holds h JOIN ${run.rooms} r ON r.id = h.scope_id WHERE h.payer_owner = ${`u:${userId}`} AND h.status = 'cativo'`);
    const methods = await this.wallet.methods(userId);
    return {
      disponivel: bal.disponivel,
      cativo: bal.cativo,
      cativoAte: lastHeld?.t ? iso(lastHeld.t) : null,
      iban: methods.iban[0] ?? null,
      desafios: challenges.map((c) => ({ id: c.id, titulo: c.title, organizas: c.owner })),
      gruposAdmin: admin.map((g) => ({ id: g.id, nome: g.name, temOutroAdmin: g.others > 0 })),
      podeApagar: bal.disponivel === 0 && admin.every((g) => g.others > 0),
      purgaEm: new Date(this.clock.now().getTime() + 30 * 86_400_000).toISOString(),
    };
  }

  /**
   * Desactiva já e apaga de vez ao fim de 30 dias. Desafios por correr são cancelados com devolução;
   * o cativo segue para o IBAN quando os desafios acabarem. Entrar de novo até lá reactiva.
   */
  async deleteAccount(userId: string, confirm: string) {
    if (confirm !== 'APAGAR') throw new DomainError('CONFIRMACAO', 'Escreve APAGAR para confirmar.');
    const p = await this.deletePreview(userId);
    if (p.disponivel > 0) throw conflict('SALDO_POR_LEVANTAR', `Levanta os ${p.disponivel} Kz disponíveis antes de apagar.`);
    const stuck = p.gruposAdmin.find((g) => !g.temOutroAdmin);
    if (stuck) throw conflict('SEM_OUTRO_ADMIN', `Passa a função de admin em ${stuck.nome} antes de apagar.`);
    const now = this.clock.now();
    await this.database.tx(async (tx) => {
      for (const c of p.desafios) {
        if (c.organizas) {
          await this.wallet.refund(tx, 'sala', c.id, `${c.titulo} foi cancelado`);
          await tx.execute(sql`UPDATE rooms SET status = 'cancelada', data = data || '{"contaApagada": true}'::jsonb WHERE id = ${c.id}`);
        } else {
          await this.wallet.refund(tx, 'sala', c.id, c.titulo, { beneficiaryId: userId });
          await tx.execute(sql`UPDATE room_members SET status = 'saiu' WHERE room_id = ${c.id} AND user_id = ${userId}`);
        }
      }
      await tx.execute(sql`UPDATE refresh_tokens SET revoked_at = ${now.toISOString()} WHERE user_id = ${userId} AND revoked_at IS NULL`);
      await tx.execute(sql`UPDATE users SET deleted_at = ${now.toISOString()}, purge_at = ${p.purgaEm} WHERE id = ${userId}`);
    });
    return { estado: 'desactivada', apagadaEm: p.purgaEm, cativo: p.cativo, cativoAte: p.cativoAte, iban: p.iban };
  }

  /** Os meus dados (AC1): tudo o que o MUNTU guarda sobre ti, em JSON. */
  async exportData(userId: string) {
    const u = await one(this.db, sql`SELECT id, phone, name, username, city, birth_date, color, privacy, notify, prefs, emergency, created_at FROM users WHERE id = ${userId}`);
    const acts = await rows(this.db, sql`SELECT id, sport, started_at, ended_at, distance_m, moving_s, status, visibility FROM ${run.activities} activities WHERE user_id = ${userId} ORDER BY started_at`);
    const money = await rows(this.db, sql`SELECT created_at, kind, title, sub, amount, status, ref FROM wallet_entries WHERE owner = ${`u:${userId}`} ORDER BY created_at`);
    const pays = await rows(this.db, sql`SELECT created_at, purpose, label, amount, method, status, receipt FROM payments WHERE payer_id = ${userId} ORDER BY created_at`);
    const posts = await rows(this.db, sql`SELECT created_at, kind, caption, media FROM ${run.posts} posts WHERE user_id = ${userId} ORDER BY created_at`);
    const groups = await rows(this.db, sql`SELECT g.name, m.role, m.created_at FROM group_members m JOIN ${run.groups} g ON g.id = m.group_id WHERE m.user_id = ${userId}`);
    const follows = await rows(this.db, sql`SELECT u.name, f.created_at FROM follows f JOIN users u ON u.id = f.followee_id WHERE f.follower_id = ${userId}`);
    return { geradoEm: this.clock.now().toISOString(), conta: u, actividades: acts, carteira: money, pagamentos: pays, publicacoes: posts, grupos: groups, aSeguir: follows };
  }

  /* ───────────────────────────── media kit (PB0, PB1) ───────────────────────────── */

  async mediaKit(viewerId: string, athleteId: string) {
    const u = await one<{ name: string; color: string; photo: string | null; city: string | null; media_kit: MediaKit | null }>(this.db, sql`SELECT name, color, photo, city, media_kit FROM users WHERE id = ${athleteId}`);
    if (!u) throw notFound('Atleta');
    if (viewerId !== athleteId && !u.media_kit?.aceita) throw notFound('Media kit');
    const c = await one<{ f: number; runs: number; wins: number; events: number }>(this.db, sql`
      SELECT (SELECT count(*)::int FROM follows WHERE followee_id = ${athleteId}) AS f,
        (SELECT count(*)::int FROM activities WHERE user_id = ${athleteId} AND sport = 'corrida' AND started_at > now() - interval '30 days') AS runs,
        (SELECT count(*)::int FROM ${run.results} x JOIN ${run.rooms} r ON r.id = x.room_id WHERE x.user_id = ${athleteId} AND r.data ? 'publicado') AS events,
        0 AS wins`);
    return {
      atletaId: athleteId,
      nome: u.name,
      cor: u.color,
      foto: u.photo,
      cidade: u.city,
      aceita: !!u.media_kit?.aceita,
      seguidores: c?.f ?? 0,
      corridasMes: c?.runs ?? 0,
      eventosAno: u.media_kit?.eventosAno ?? c?.events ?? 0,
      vitorias: await this.wins(athleteId),
      pacotes: u.media_kit?.pacotes ?? [],
      publicoLuandaPct: u.media_kit?.publicoLuandaPct ?? null,
      entregas: 'Verificadas por GPS',
      comissaoMuntu: 0,
    };
  }
  async setMediaKit(userId: string, k: MediaKit) {
    await this.db.execute(sql`UPDATE users SET media_kit = ${JSON.stringify(k)}::jsonb WHERE id = ${userId}`);
    return this.mediaKit(userId, userId);
  }

  /* ───────────────────────── perfil com estatísticas (N5, AP1) ───────────────────────── */

  /** Desafios publicados em que ficou em 1.º. */
  private async wins(id: string) {
    const r = await one<{ n: number }>(this.db, sql`
      SELECT count(*)::int AS n FROM (
        SELECT x.user_id, rank() OVER (PARTITION BY x.room_id ORDER BY x.time_s + x.penalty_s) AS rk
        FROM ${run.results} x JOIN ${run.rooms} r ON r.id = x.room_id
        WHERE r.data ? 'publicado' AND x.status = 'valido' AND x.time_s IS NOT NULL AND x.room_id IN (SELECT room_id FROM ${run.results} room_results WHERE user_id = ${id})
      ) t WHERE t.user_id = ${id} AND t.rk = 1`);
    return r?.n ?? 0;
  }

  async profile(viewerId: string, id: string) {
    const ex = this.db;
    const u = await getUser(ex, id);
    if (viewerId !== id && (await blockedBetween(ex, viewerId, id))) throw notFound('Atleta');
    const year = luandaDate(this.clock.now()).slice(0, 4);
    const month = luandaDate(this.clock.now()).slice(0, 7);
    const x = await one<{ bio: string; media_kit: MediaKit | null; followers: number; following: number; km_year: number; best10: number | null; best5: number | null; best21: number | null; m_km: number; m_runs: number; m_s: number; m_m: number; groups: number; brands: number; terr: number; live_km: number | null }>(ex, sql`
      SELECT u.bio, u.media_kit,
        (SELECT count(*)::int FROM follows WHERE followee_id = ${id}) AS followers,
        (SELECT count(*)::int FROM follows WHERE follower_id = ${id}) AS following,
        (SELECT coalesce(sum(valid_distance_m), 0)::float / 1000 FROM activities WHERE user_id = ${id} AND sport = 'corrida' AND day >= ${`${year}-01-01`}::date) AS km_year,
        (SELECT min(seconds)::int FROM ${run.records} records WHERE user_id = ${id} AND metric = '10k') AS best10,
        (SELECT min(seconds)::int FROM ${run.records} records WHERE user_id = ${id} AND metric = '5k') AS best5,
        (SELECT min(seconds)::int FROM ${run.records} records WHERE user_id = ${id} AND metric = '21k') AS best21,
        (SELECT coalesce(sum(valid_distance_m), 0)::float / 1000 FROM activities WHERE user_id = ${id} AND sport = 'corrida' AND day >= ${`${month}-01`}::date) AS m_km,
        (SELECT count(*)::int FROM activities WHERE user_id = ${id} AND sport = 'corrida' AND day >= ${`${month}-01`}::date) AS m_runs,
        (SELECT coalesce(sum(moving_s), 0)::int FROM activities WHERE user_id = ${id} AND sport = 'corrida' AND day >= ${`${month}-01`}::date) AS m_s,
        (SELECT coalesce(sum(distance_m), 0)::int FROM activities WHERE user_id = ${id} AND sport = 'corrida' AND day >= ${`${month}-01`}::date) AS m_m,
        (SELECT count(*)::int FROM group_members m JOIN ${run.groups} g ON g.id = m.group_id WHERE m.user_id = ${id} AND m.status = 'activo' AND (NOT g.private OR ${viewerId} = ${id})) AS groups,
        (SELECT count(*)::int FROM ${run.rooms} r WHERE r.kind = 'proposta' AND r.status IN ('a_decorrer', 'terminada') AND EXISTS (SELECT 1 FROM ${run.participants} m WHERE m.room_id = r.id AND m.user_id = ${id})) AS brands,
        (SELECT coalesce(sum(area_m2), 0)::float FROM ${run.cells} territory_cells WHERE owner_id = ${id} AND season = ${month}) AS terr,
        (SELECT (m.data->>'distanciaM')::float / 1000 FROM ${run.participants} m JOIN ${run.rooms} r ON r.id = m.room_id WHERE m.user_id = ${id} AND r.status = 'a_decorrer' AND (m.data->>'em')::timestamptz > now() - interval '5 minutes' ORDER BY (m.data->>'em') DESC LIMIT 1) AS live_km
      FROM users u WHERE u.id = ${id}`);
    const rel = await relation(ex, viewerId, id);
    const followsMe = viewerId !== id && !!(await one(ex, sql`SELECT 1 FROM follows WHERE follower_id = ${id} AND followee_id = ${viewerId}`));
    const mutual = viewerId !== id ? await one<{ n: number; names: string[] }>(ex, sql`
      SELECT count(*)::int AS n, (array_agg(u.name ORDER BY u.name))[1:3] AS names FROM follows a JOIN follows b ON b.follower_id = a.followee_id AND b.followee_id = ${id}
      JOIN users u ON u.id = a.followee_id WHERE a.follower_id = ${viewerId} AND a.followee_id <> ${id}`) : null;
    // Tu contra esta pessoa: desafios publicados em que correram os dois.
    const h2h = viewerId !== id ? await one<{ me: number; them: number }>(ex, sql`
      SELECT count(*) FILTER (WHERE a.time_s + a.penalty_s < b.time_s + b.penalty_s)::int AS me, count(*) FILTER (WHERE b.time_s + b.penalty_s < a.time_s + a.penalty_s)::int AS them
      FROM ${run.results} a JOIN ${run.results} b ON b.room_id = a.room_id AND b.user_id = ${id} JOIN ${run.rooms} r ON r.id = a.room_id
      WHERE a.user_id = ${viewerId} AND a.status = 'valido' AND b.status = 'valido' AND r.data ? 'publicado'`) : null;
    const challenges = await one<{ w: number; l: number }>(ex, sql`
      SELECT count(*) FILTER (WHERE t.rk = 1)::int AS w, count(*) FILTER (WHERE t.rk > 1)::int AS l FROM (
        SELECT x.user_id, x.created_at, rank() OVER (PARTITION BY x.room_id ORDER BY x.time_s + x.penalty_s) AS rk
        FROM ${run.results} x JOIN ${run.rooms} r ON r.id = x.room_id WHERE r.data ? 'publicado' AND x.status = 'valido' AND x.time_s IS NOT NULL
      ) t WHERE t.user_id = ${id} AND t.created_at >= ${`${month}-01`}::date`);
    const pts = await this.points.summary(ex, id);
    const first = await one<{ name: string }>(ex, sql`SELECT g.name FROM group_members m JOIN ${run.groups} g ON g.id = m.group_id WHERE m.user_id = ${id} AND m.status = 'activo' AND NOT g.private ORDER BY m.created_at LIMIT 1`);
    return {
      id,
      nome: u.name,
      utilizador: u.username,
      foto: u.photo,
      cor: u.color,
      cidade: u.city,
      bio: x?.bio ?? '',
      nivel: pts.nivel,
      grupoPrincipal: first?.name ?? null,
      seguidores: x?.followers ?? 0,
      aSeguir: x?.following ?? 0,
      kmAno: Math.round(x?.km_year ?? 0),
      melhor10k: x?.best10 ?? null,
      marcas: { '5k': x?.best5 ?? null, '10k': x?.best10 ?? null, '21k': x?.best21 ?? null },
      vitorias: await this.wins(id),
      grupos: x?.groups ?? 0,
      contratos: x?.brands ?? 0,
      territorioKm2: Math.round(((x?.terr ?? 0) / 1e6) * 100) / 100,
      mes: { km: Math.round(x?.m_km ?? 0), corridas: x?.m_runs ?? 0, ritmoSKm: x?.m_m ? Math.round((x.m_s ?? 0) / (x.m_m / 1000)) : null, desafios: `${challenges?.w ?? 0}–${challenges?.l ?? 0}` },
      aCorrerAgoraKm: x?.live_km ?? null,
      aceitaPatrocinios: !!x?.media_kit?.aceita,
      relacao: viewerId === id ? null : { aSeguir: rel.follows, segueTe: followsMe, amigos: rel.friends, emComum: mutual?.n ?? 0, emComumNomes: mutual?.names ?? [], frenteAFrente: h2h ? `${h2h.me}–${h2h.them}` : null },
    };
  }

  /** SG1 · Seguidores, a seguir e pedidos (quem te segue e ainda não segues de volta). */
  async follows(viewerId: string, id: string, lista: 'seguidores' | 'seguindo' | 'pedidos', q?: string) {
    const term = `%${(q ?? '').toLowerCase()}%`;
    const base =
      lista === 'seguindo'
        ? sql`SELECT f.followee_id AS uid FROM follows f WHERE f.follower_id = ${id}`
        : lista === 'pedidos'
          ? sql`SELECT f.follower_id AS uid FROM follows f WHERE f.followee_id = ${id} AND NOT EXISTS (SELECT 1 FROM follows b WHERE b.follower_id = ${id} AND b.followee_id = f.follower_id) AND f.created_at > now() - interval '7 days'`
          : sql`SELECT f.follower_id AS uid FROM follows f WHERE f.followee_id = ${id}`;
    const list = await rows<{ id: string; name: string; username: string | null; color: string; photo: string | null; city: string | null; segues: boolean; group: string | null; best10: number | null; created_at: string }>(this.db, sql`
      SELECT u.id, u.name, u.username, u.color, u.photo, u.city, u.created_at,
        EXISTS (SELECT 1 FROM follows x WHERE x.follower_id = ${viewerId} AND x.followee_id = u.id) AS segues,
        (SELECT g.name FROM group_members m JOIN ${run.groups} g ON g.id = m.group_id WHERE m.user_id = u.id AND m.status = 'activo' AND NOT g.private LIMIT 1) AS "group",
        (SELECT min(seconds)::int FROM ${run.records} r WHERE r.user_id = u.id AND r.metric = '10k') AS best10
      FROM users u WHERE u.id IN (${base}) AND u.deleted_at IS NULL AND lower(u.name || ' ' || coalesce(u.username, '')) LIKE ${term}
      ORDER BY u.name LIMIT 200`);
    const c = await one<{ a: number; b: number; p: number }>(this.db, sql`
      SELECT (SELECT count(*)::int FROM follows WHERE followee_id = ${id}) AS a, (SELECT count(*)::int FROM follows WHERE follower_id = ${id}) AS b,
        (SELECT count(*)::int FROM follows f WHERE f.followee_id = ${id} AND NOT EXISTS (SELECT 1 FROM follows x WHERE x.follower_id = ${id} AND x.followee_id = f.follower_id) AND f.created_at > now() - interval '7 days') AS p`);
    const v = list.map((u) => ({ atletaId: u.id, nome: u.name, utilizador: u.username, cor: u.color, foto: u.photo, sub: u.group ?? u.city ?? '', segues: u.segues, eu: u.id === viewerId }));
    return { contagem: { seguidores: c?.a ?? 0, seguindo: c?.b ?? 0, pedidos: c?.p ?? 0 }, seguesDeVolta: v.filter((x) => x.segues), aindaNao: v.filter((x) => !x.segues && !x.eu), lista: v };
  }

  /** GL1 · Os grupos de alguém (os privados só o próprio vê). */
  async groups(viewerId: string, id: string) {
    const list = await rows<{ id: string; name: string; role: string; private: boolean; n: number; live: boolean; unread: number }>(this.db, sql`
      SELECT g.id, g.name, m.role, g.private,
        (SELECT count(*)::int FROM group_members x WHERE x.group_id = g.id AND x.status = 'activo') AS n,
        EXISTS (SELECT 1 FROM ${run.rooms} r WHERE r.group_id = g.id AND r.status = 'a_decorrer') AS live,
        (SELECT count(*)::int FROM messages x WHERE x.conv = 'grupo:' || g.id AND x.author_id <> ${viewerId} AND NOT x.hidden
           AND x.created_at > coalesce((SELECT read_at FROM conv_reads r WHERE r.user_id = ${viewerId} AND r.conv = 'grupo:' || g.id), 'epoch')) AS unread
      FROM ${run.groups} g JOIN group_members m ON m.group_id = g.id AND m.user_id = ${id} AND m.status = 'activo'
      WHERE (NOT g.private OR ${viewerId} = ${id}) ORDER BY m.role = 'membro', g.name`);
    return {
      grupos: list.map((g) => ({ id: g.id, nome: g.name, papel: g.role, membros: g.n, aoVivo: g.live, porLer: viewerId === id ? g.unread : 0, privado: g.private })),
    };
  }
}
