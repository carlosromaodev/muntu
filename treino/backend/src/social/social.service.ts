import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { run } from '../db/running.js';
import { Clock } from '../common/clock.js';
import { DomainError, forbidden, notFound } from '../common/errors.js';
import { uuidv7 } from '../common/ids.js';
import { DATABASE, one, rows, type Database, type Exec } from '../db/database.js';
import { NotifyService } from '../core/notify.service.js';
import { PointsService } from '../core/points.service.js';
import { canSee, getUser, rankingName, relation } from '../profile/people.js';
import { STAFF } from '../groups/roles.js';

/** Código curto sem letras que se confundem (0/O, 1/I): K7Q2M4 (FU2). */
function shortCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const b = randomBytes(6);
  return Array.from(b, (x) => abc[x % abc.length]).join('');
}

type Group = { sport: string; id: string; name: string; kinds: string[]; entry: 'publica' | 'aprovacao' | 'convite'; internal_ranking: boolean; members_create_challenges: boolean; invite_code: string; owner_id: string };

@Injectable()
export class SocialService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly clock: Clock,
    private readonly points: PointsService,
    private readonly notify: NotifyService,
  ) {}

  /* ───────── seguir ───────── */
  async follow(userId: string, otherId: string, on: boolean) {
    if (userId === otherId) throw new DomainError('PEDIDO_INVALIDO', 'Não te podes seguir a ti.');
    await getUser(this.database.db, otherId);
    if (on) {
      await this.database.tx(async (tx) => {
        const r = await tx.execute(sql`INSERT INTO follows (follower_id, followee_id) VALUES (${userId}, ${otherId}) ON CONFLICT DO NOTHING RETURNING follower_id`);
        if ((Array.isArray(r) ? r.length : (r as { rows: unknown[] }).rows.length) > 0) {
          const me = await getUser(tx, userId);
          await this.notify.send(tx, otherId, { kind: 'seguidor', title: `${me.name} começou a seguir-te`, link: `/atleta?id=${userId}` });
        }
      });
    } else await this.database.db.execute(sql`DELETE FROM follows WHERE follower_id = ${userId} AND followee_id = ${otherId}`);
    return { aSeguir: on, ...(await relation(this.database.db, userId, otherId)) };
  }

  /** FU1 · Perfil de atleta: só o que a pessoa tornou público; a localização nunca aparece. */
  async athlete(viewerId: string, id: string) {
    const ex = this.database.db;
    const u = await getUser(ex, id);
    const rel = await relation(ex, viewerId, id);
    const c = await one<{ followers: number; runs: number }>(ex, sql`
      SELECT (SELECT count(*) FROM follows WHERE followee_id = ${id})::int AS followers,
             (SELECT count(*) FROM activities WHERE user_id = ${id} AND sport = 'corrida')::int AS runs`);
    const recs = await rows<{ metric: string; s: number }>(ex, sql`SELECT metric, min(seconds)::int AS s FROM ${run.records} records WHERE user_id = ${id} AND official GROUP BY metric`);
    const together = await one<{ n: number }>(ex, sql`
      SELECT count(*)::int AS n FROM race_entries a JOIN race_entries b ON a.race_id = b.race_id WHERE a.user_id = ${viewerId} AND b.user_id = ${id} AND a.time_s IS NOT NULL AND b.time_s IS NOT NULL`);
    const groups = await rows<{ name: string }>(ex, sql`
      SELECT g.name FROM ${run.groups} g JOIN group_members a ON a.group_id = g.id AND a.user_id = ${viewerId} AND a.status = 'activo'
      JOIN group_members b ON b.group_id = g.id AND b.user_id = ${id} AND b.status = 'activo'`);
    return {
      id,
      nome: u.name,
      utilizador: u.username,
      foto: u.photo,
      cidade: u.city,
      cor: u.color,
      seguidores: c!.followers,
      corridas: c!.runs,
      aSeguir: rel.follows,
      amigos: rel.friends,
      marcas: canSee(rel, 'seguidores') || rel.friends ? Object.fromEntries(recs.map((r) => [r.metric, r.s])) : {},
      emComum: { corridasJuntas: together!.n, grupos: groups.map((g) => g.name) },
    };
  }

  /* ───────── convites (FU2) ───────── */
  async myInvite(userId: string) {
    return this.database.tx(async (tx) => {
      let c = await one<{ code: string }>(tx, sql`SELECT code FROM invite_codes WHERE user_id = ${userId}`);
      if (!c) {
        c = { code: shortCode() };
        await tx.execute(sql`INSERT INTO invite_codes (code, user_id) VALUES (${c.code}, ${userId})`);
      }
      const used = await one<{ n: number }>(tx, sql`SELECT count(*)::int AS n FROM invite_uses WHERE code = ${c.code}`);
      return { codigo: c.code, link: `https://treinos.muntu.ao/c/${c.code}`, aceites: used!.n };
    });
  }

  /** Quem entra com o código fica logo amigo de quem convidou (seguem-se os dois). +50 pontos a quem convidou (RW1). */
  async acceptInvite(userId: string, code: string) {
    return this.database.tx(async (tx) => {
      const c = await one<{ user_id: string }>(tx, sql`SELECT user_id FROM invite_codes WHERE code = ${code.toUpperCase()}`);
      if (!c) throw notFound('Convite');
      if (c.user_id === userId) throw new DomainError('PEDIDO_INVALIDO', 'Esse convite é teu.');
      const used = await one(tx, sql`SELECT 1 FROM invite_uses WHERE invited_id = ${userId}`);
      if (used) throw new DomainError('CONVITE_USADO', 'Já entraste com um convite.', 409);
      await tx.execute(sql`INSERT INTO invite_uses (invited_id, code) VALUES (${userId}, ${code.toUpperCase()})`);
      await tx.execute(sql`INSERT INTO follows (follower_id, followee_id) VALUES (${userId}, ${c.user_id}), (${c.user_id}, ${userId}) ON CONFLICT DO NOTHING`);
      await this.points.award(tx, c.user_id, 'convite', userId);
      const me = await getUser(tx, userId);
      await this.notify.send(tx, c.user_id, { kind: 'convite_aceite', title: `${me.name || 'Alguém'} entrou com o teu convite`, body: '+50 pontos', link: `/atleta?id=${userId}` });
      return { amigoDe: c.user_id };
    });
  }

  /* ───────── grupos (FU3) ───────── */
  async createGroup(userId: string, b: { nome: string; tipos: ('corrida' | 'trail')[]; modalidade?: 'corrida' | 'trail'; entrada: Group['entry']; rankingInterno?: boolean; membrosCriamDesafios?: boolean }) {
    const id = uuidv7();
    await this.database.tx(async (tx) => {
      await tx.execute(sql`
        INSERT INTO groups (id, name, sport, kinds, entry, internal_ranking, members_create_challenges, invite_code, owner_id)
        VALUES (${id}, ${b.nome}, ${b.modalidade ?? b.tipos[0]}, ${`{${b.tipos.join(',')}}`}::text[], ${b.entrada}, ${b.rankingInterno ?? true}, ${b.membrosCriamDesafios ?? false}, ${shortCode()}, ${userId})`);
      await tx.execute(sql`INSERT INTO group_members (group_id, user_id, role, status) VALUES (${id}, ${userId}, 'dono', 'activo')`);
    });
    return this.group(userId, id);
  }

  private async loadGroup(ex: Exec, id: string) {
    const g = await one<Group>(ex, sql`SELECT * FROM ${run.groups} groups WHERE id = ${id}`);
    if (!g) throw notFound('Grupo');
    return g;
  }

  async group(viewerId: string, id: string) {
    const ex = this.database.db;
    const g = await this.loadGroup(ex, id);
    const me = await one<{ role: string; status: string }>(ex, sql`SELECT role, status FROM group_members WHERE group_id = ${id} AND user_id = ${viewerId}`);
    const n = await one<{ a: number; p: number }>(ex, sql`SELECT count(*) FILTER (WHERE status = 'activo')::int AS a, count(*) FILTER (WHERE status = 'pendente')::int AS p FROM group_members WHERE group_id = ${id}`);
    const admin = me?.status === 'activo' && STAFF.includes(me.role);
    return {
      id: g.id,
      nome: g.name,
      tipos: [g.sport],
      modalidade: g.sport,
      entrada: g.entry,
      rankingInterno: g.internal_ranking,
      membrosCriamDesafios: g.members_create_challenges,
      membros: n!.a,
      eu: me ? { papel: me.role, estado: me.status } : null,
      ...(admin ? { codigoConvite: g.invite_code, pedidosPendentes: n!.p } : {}),
    };
  }

  /** Entrar: pública entra já; com aprovação fica pendente; só convite exige o código (FU3, RN-T45). */
  async joinGroup(userId: string, id: string, code?: string) {
    return this.database.tx(async (tx) => {
      const g = await this.loadGroup(tx, id);
      if (g.entry === 'convite' && code?.toUpperCase() !== g.invite_code) throw forbidden('Este grupo é só por convite.');
      const status = g.entry === 'aprovacao' && code?.toUpperCase() !== g.invite_code ? 'pendente' : 'activo';
      await tx.execute(sql`INSERT INTO group_members (group_id, user_id, status) VALUES (${id}, ${userId}, ${status}) ON CONFLICT DO NOTHING`);
      if (status === 'pendente') {
        const me = await getUser(tx, userId);
        const admins = await rows<{ user_id: string }>(tx, sql`SELECT user_id FROM group_members WHERE group_id = ${id} AND role IN ('dono', 'admin', 'capitao') AND status = 'activo'`);
        for (const a of admins) await this.notify.send(tx, a.user_id, { kind: 'pedido_grupo', title: `${me.name} quer entrar em ${g.name}`, link: `/grupo?id=${id}` });
      }
      return { estado: status };
    });
  }

  async pending(userId: string, id: string) {
    await this.requireAdmin(this.database.db, userId, id);
    const r = await rows<{ user_id: string; name: string; created_at: string }>(this.database.db, sql`
      SELECT m.user_id, u.name, m.created_at FROM group_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ${id} AND m.status = 'pendente' ORDER BY m.created_at`);
    return r.map((x) => ({ atletaId: x.user_id, nome: x.name, pedidoEm: x.created_at }));
  }

  async decide(userId: string, id: string, otherId: string, approve: boolean) {
    return this.database.tx(async (tx) => {
      const g = await this.requireAdmin(tx, userId, id);
      const p = await one(tx, sql`SELECT 1 FROM ${run.members} group_members WHERE group_id = ${id} AND user_id = ${otherId} AND status = 'pendente'`);
      if (!p) throw notFound('Pedido');
      if (approve) await tx.execute(sql`UPDATE group_members SET status = 'activo' WHERE group_id = ${id} AND user_id = ${otherId}`);
      else await tx.execute(sql`DELETE FROM group_members WHERE group_id = ${id} AND user_id = ${otherId}`);
      await this.notify.send(tx, otherId, { kind: 'pedido_grupo_decidido', title: approve ? `Entraste em ${g.name}` : `O pedido para ${g.name} não foi aceite`, link: approve ? `/grupo?id=${id}` : undefined });
      return { estado: approve ? 'activo' : 'recusado' };
    });
  }

  private async requireAdmin(ex: Exec, userId: string, id: string) {
    const g = await this.loadGroup(ex, id);
    const m = await one<{ role: string }>(ex, sql`SELECT role FROM ${run.members} group_members WHERE group_id = ${id} AND user_id = ${userId} AND status = 'activo'`);
    if (!m || !STAFF.includes(m.role)) throw forbidden('Só quem gere o grupo pode fazer isto.');
    return g;
  }

  async myGroups(userId: string) {
    return rows(this.database.db, sql`
      SELECT g.id, g.name AS nome, m.status AS estado, m.role AS papel, (SELECT count(*) FROM group_members x WHERE x.group_id = g.id AND x.status = 'activo')::int AS membros
      FROM ${run.groups} g JOIN group_members m ON m.group_id = g.id WHERE m.user_id = ${userId} ORDER BY g.name`);
  }

  /** FU6 · Feed: corridas de quem segues ou dos grupos que te deixam ver. */
  async feed(viewerId: string, scope: 'publico' | 'amigos' | 'grupos', before?: string) {
    const ex = this.database.db;
    const cursor = before ?? this.clock.now().toISOString();
    const authors =
      scope === 'publico'
        ? sql`SELECT id FROM users WHERE deleted_at IS NULL`
        : scope === 'amigos'
        ? sql`SELECT followee_id FROM follows WHERE follower_id = ${viewerId}`
        : sql`SELECT b.user_id FROM ${run.members} a JOIN ${run.members} b ON a.group_id = b.group_id WHERE a.user_id = ${viewerId} AND a.status = 'activo' AND b.status = 'activo' AND b.user_id <> ${viewerId}`;
    const list = await rows<{ id: string; user_id: string; name: string; privacy: object; color: string; photo: string | null; sport: string; started_at: string; distance_m: number; moving_s: number; visibility: string; claps: number; clapped: boolean; pr: boolean; comments: number }>(ex, sql`
      SELECT a.id, a.user_id, u.name, u.privacy, u.color, u.photo, a.sport, a.started_at, a.distance_m, a.moving_s, a.visibility,
        (SELECT count(*) FROM claps c WHERE c.activity_id = a.id)::int AS claps,
        (SELECT count(*) FROM messages m WHERE m.conv = 'act:' || a.id AND NOT m.hidden)::int AS comments,
        EXISTS (SELECT 1 FROM claps c WHERE c.activity_id = a.id AND c.user_id = ${viewerId}) AS clapped,
        EXISTS (SELECT 1 FROM ${run.records} r WHERE r.activity_id = a.id AND r.official) AS pr
      FROM ${run.activities} a JOIN users u ON u.id = a.user_id
      WHERE a.user_id IN (${authors}) AND a.started_at < ${cursor} AND a.visibility <> 'eu'
        AND (${scope} <> 'publico' OR a.visibility = 'todos')
        AND u.deleted_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id = ${viewerId} AND b.other_id = a.user_id) OR (b.other_id = ${viewerId} AND b.user_id = a.user_id AND b.kind = 'bloqueio'))
      ORDER BY a.started_at DESC LIMIT 60`);
    const out = [];
    for (const a of list) {
      if (!canSee(await relation(ex, viewerId, a.user_id), a.visibility)) continue;
      out.push({
        actividadeId: a.id,
        atletaId: a.user_id,
        nome: rankingName({ id: a.user_id, name: a.name, privacy: a.privacy }, viewerId),
        cor: a.color,
        foto: rankingName({ id: a.user_id, name: a.name, privacy: a.privacy }, viewerId) === a.name || a.user_id === viewerId ? a.photo : null,
        visibilidade: a.visibility,
        comentarios: a.comments,
        desporto: a.sport,
        inicio: new Date(a.started_at).toISOString(),
        distanciaM: a.distance_m,
        tempoS: a.moving_s,
        ritmoSKm: a.distance_m ? Math.round(a.moving_s / (a.distance_m / 1000)) : null,
        recorde: a.pr,
        aplausos: { total: a.claps, meu: a.clapped },
      });
      if (out.length >= 20) break;
    }
    const posts = await rows<any>(ex, sql`
      SELECT p.id, p.user_id, u.name, u.color, u.photo, p.kind, p.caption, p.media, p.visibility, p.created_at, p.overlay, p.hide_ends,
        a.id AS activity_id, a.distance_m, a.moving_s,
        (SELECT count(*)::int FROM post_claps c WHERE c.post_id = p.id) AS claps,
        EXISTS (SELECT 1 FROM post_claps c WHERE c.post_id = p.id AND c.user_id = ${viewerId}) AS clapped,
        (SELECT count(*)::int FROM messages m WHERE m.conv = 'pub:' || p.id AND NOT m.hidden) AS comments
      FROM ${run.posts} p JOIN users u ON u.id = p.user_id LEFT JOIN ${run.activities} a ON a.id = p.activity_id
      WHERE p.group_id IS NULL AND p.user_id IN (${authors}) AND p.created_at < ${cursor} AND u.deleted_at IS NULL
        AND (${scope} <> 'publico' OR p.visibility = 'todos')
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id = ${viewerId} AND b.other_id = p.user_id) OR (b.other_id = ${viewerId} AND b.user_id = p.user_id AND b.kind = 'bloqueio'))
      ORDER BY p.created_at DESC LIMIT 60`);
    const publicacoes = [];
    for (const p of posts) {
      if (!canSee(await relation(ex, viewerId, p.user_id), p.visibility)) continue;
      publicacoes.push({ id: p.id, atletaId: p.user_id, nome: p.name, cor: p.color, foto: p.photo, tipo: p.kind,
        legenda: p.caption, media: p.media, visibilidade: p.visibility, em: new Date(p.created_at).toISOString(),
        actividade: p.activity_id ? { id: p.activity_id, distanciaM: p.distance_m, tempoS: p.moving_s, ritmoSKm: p.distance_m ? Math.round(p.moving_s / (p.distance_m / 1000)) : null } : null,
        sobreposicao: p.overlay, esconderPontas: p.hide_ends, aplausos: { total: p.claps, meu: p.clapped }, comentarios: p.comments, eu: p.user_id === viewerId });
      if (publicacoes.length >= 20) break;
    }
    return { ambito: scope, lista: out, publicacoes };
  }

  /** Procurar atletas pelo nome (para seguir, Chase e estafetas). */
  async search(viewerId: string, q?: string) {
    const term = `%${(q ?? '').trim().toLowerCase()}%`;
    const list = await rows<{ id: string; name: string; color: string; username: string | null; photo: string | null; privacy: Record<string, unknown>; segues: boolean; segue_me: boolean }>(this.database.db, sql`
      SELECT u.id, u.name, u.color, u.username, u.photo, u.privacy,
        EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = ${viewerId} AND f.followee_id = u.id) AS segues,
        EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = u.id AND f.followee_id = ${viewerId}) AS segue_me
      FROM users u
      WHERE u.id <> ${viewerId} AND u.name <> '' AND u.deleted_at IS NULL AND (lower(u.name) LIKE ${term} OR lower(coalesce(u.username, '')) LIKE ${term})
      ORDER BY segues DESC, u.name LIMIT 40`);
    return list.map((u) => ({ id: u.id, nome: rankingName(u as never, viewerId), utilizador: u.username, foto: u.photo, cor: u.color, segues: u.segues, segueTe: u.segue_me }));
  }

  /**
   * A8 · Quem dos meus contactos já usa o MUNTU. A app manda só os números (normalizados
   * para os 9 dígitos angolanos); nada fica guardado e só voltam contas com o registo feito.
   */
  async fromContacts(viewerId: string, phones: string[]) {
    const set = [...new Set(phones.map((p) => p.replace(/\D/g, '').replace(/^(00)?244/, '')).filter((p) => /^9\d{8}$/.test(p)))].slice(0, 3000);
    if (!set.length) return [];
    // O número volta só para quem já o tem nos contactos (para a app juntar ao nome do contacto).
    const list = await rows<{ id: string; name: string; color: string; username: string | null; photo: string | null; segues: boolean; phone: string }>(this.database.db, sql`
      SELECT u.id, u.name, u.color, u.username, u.photo, u.phone,
        EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = ${viewerId} AND f.followee_id = u.id) AS segues
      FROM users u
      WHERE u.id <> ${viewerId} AND u.onboarded_at IS NOT NULL AND u.deleted_at IS NULL AND u.phone = ANY(${`{${set.join(',')}}`}::text[])
      ORDER BY u.name LIMIT 100`);
    return list.map((u) => ({ id: u.id, nome: u.name, utilizador: u.username, foto: u.photo, cor: u.color, segues: u.segues, telefone: u.phone }));
  }

  /** FU3 · Grupos abertos onde ainda não estou (públicos e com aprovação). */
  async discover(userId: string) {
    return rows(this.database.db, sql`
      SELECT g.id, g.name AS nome, g.entry AS entrada, ARRAY[g.sport] AS tipos,
        (SELECT count(*) FROM group_members x WHERE x.group_id = g.id AND x.status = 'activo')::int AS membros
      FROM ${run.groups} g
      WHERE g.entry <> 'convite' AND NOT EXISTS (SELECT 1 FROM ${run.members} m WHERE m.group_id = g.id AND m.user_id = ${userId})
      ORDER BY membros DESC, g.name LIMIT 30`);
  }

  /** Entrar num grupo com o código de convite dele (6 letras). */
  async joinByCode(userId: string, code: string) {
    const g = await one<{ id: string; name: string }>(this.database.db, sql`SELECT id, name FROM ${run.groups} groups WHERE invite_code = ${code.toUpperCase()}`);
    if (!g) throw notFound('Grupo com esse código');
    const r = await this.joinGroup(userId, g.id, code);
    return { ...r, grupoId: g.id, nome: g.name };
  }
}
