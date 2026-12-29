import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { run } from '../db/running.js';
import { Clock } from '../common/clock.js';
import { DomainError, forbidden, notFound } from '../common/errors.js';
import { uuidv7 } from '../common/ids.js';
import { DATABASE, one, rows, type Database, type Exec } from '../db/database.js';
import { NotifyService } from '../core/notify.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { ROOM_KINDS, eventData, validateParticipant, validateRoomData } from '../domain/running.js';
import { canSee, relation } from '../profile/people.js';
import { STAFF } from '../groups/roles.js';
import { blockedBetween } from '../moderation/moderation.service.js';

/** Modos que usam salas. As regras de cada modo vão em `dados` e são lidas pela app. */
export { ROOM_KINDS };
export const SELF_ROLES = ['participante', 'fugitivo', 'perseguidor', 'reserva'];
/* Também: 'piloto', 'copiloto', 'titular' (GvG) dados pelo admin do grupo. */
export type RoomKind = (typeof ROOM_KINDS)[number];
export const ROOM_STATUS = ['rascunho', 'aberta', 'a_decorrer', 'pausada', 'terminada', 'cancelada'] as const;
export const MEMBER_STATUS = ['pedido', 'convidado', 'aceite', 'inscrito', 'pago', 'pronto', 'recusado', 'saiu'] as const;

type Room = { id: string; kind: string; owner_id: string; group_id: string | null; title: string; data: Record<string, unknown>; status: string; visibility: string; starts_at: Date | string | null; created_at: Date | string; updated_at: Date | string };
type Member = { user_id: string; name: string; color: string; photo: string | null; role: string; status: string; team: string | null; data: Record<string, unknown> };

const iso = (d: Date | string | null) => (d ? new Date(d).toISOString() : null);
const MSG_KINDS = ['texto', 'alerta', 'cobranca', 'proposta', 'treino', 'sistema'] as const;

@Injectable()
export class RoomsService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly clock: Clock,
    private readonly notify: NotifyService,
    private readonly wallet: WalletService,
  ) {}

  private get db() {
    return this.database.db;
  }

  async isGroupMember(ex: Exec, userId: string, groupId: string, admin = false) {
    const m = await one<{ role: string }>(ex, sql`SELECT role FROM ${run.members} group_members WHERE group_id = ${groupId} AND user_id = ${userId} AND status = 'activo'`);
    return !!m && (!admin || STAFF.includes(m.role));
  }

  async room(ex: Exec, id: string) {
    const r = await one<Room>(ex, sql`SELECT * FROM ${run.rooms} rooms WHERE id = ${id}`);
    if (!r) throw notFound('Sala');
    return r;
  }

  async canView(ex: Exec, userId: string, r: Room) {
    if (r.owner_id === userId || r.visibility === 'publica') return true;
    if (await one(ex, sql`SELECT 1 FROM ${run.participants} room_members WHERE room_id = ${r.id} AND user_id = ${userId}`)) return true;
    return !!r.group_id && (await this.isGroupMember(ex, userId, r.group_id));
  }

  async canManage(ex: Exec, userId: string, r: Room) {
    if (r.owner_id === userId) return true;
    const m = await one<{ role: string }>(ex, sql`SELECT role FROM ${run.participants} room_members WHERE room_id = ${r.id} AND user_id = ${userId}`);
    if (m && ['organizador', 'admin', 'fiscal'].includes(m.role)) return true;
    return !!r.group_id && (await this.isGroupMember(ex, userId, r.group_id, true));
  }

  async members(ex: Exec, roomId: string) {
    return rows<Member>(ex, sql`
      SELECT m.user_id, u.name, u.color, u.photo, m.role, m.status, m.team, m.data
      FROM ${run.participants} m JOIN users u ON u.id = m.user_id
      WHERE m.room_id = ${roomId} AND m.status <> 'saiu'
      ORDER BY m.created_at`);
  }

  private view(r: Room, userId: string, members: Member[], canManage: boolean) {
    const me = members.find((m) => m.user_id === userId);
    return {
      id: r.id,
      tipo: r.kind,
      titulo: r.title,
      dados: eventData(r.kind, r.data ?? {}),
      estado: r.status,
      visibilidade: r.visibility,
      grupoId: r.group_id,
      comeca: iso(r.starts_at),
      criadaEm: iso(r.created_at),
      donoId: r.owner_id,
      gerir: canManage,
      eu: me ? { papel: me.role, estado: me.status, equipa: me.team, dados: me.data } : null,
      membros: members.map((m) => ({ atletaId: m.user_id, nome: m.name, cor: m.color, foto: m.photo, papel: m.role, estado: m.status, equipa: m.team, dados: m.data, eu: m.user_id === userId })),
    };
  }

  /** Salas que posso ver de um tipo: as minhas, as do meu grupo e as públicas abertas. */
  async list(userId: string, kind?: string, groupId?: string) {
    const list = await rows<Room & { n: number; my_status: string | null }>(
      this.db,
      sql`
      SELECT r.*, (SELECT count(*)::int FROM ${run.participants} x WHERE x.room_id = r.id AND x.status NOT IN ('recusado', 'saiu')) AS n,
             (SELECT status FROM ${run.participants} x WHERE x.room_id = r.id AND x.user_id = ${userId}) AS my_status
      FROM ${run.rooms} r
      WHERE (${kind ?? null}::text IS NULL OR r.kind = ${kind ?? null})
        AND (${groupId ?? null}::uuid IS NULL OR r.group_id = ${groupId ?? null})
        AND r.status <> 'cancelada'
        AND (r.owner_id = ${userId}
          OR EXISTS (SELECT 1 FROM ${run.participants} x WHERE x.room_id = r.id AND x.user_id = ${userId} AND x.status <> 'saiu')
          OR (r.visibility = 'publica' AND r.status IN ('aberta', 'a_decorrer'))
          OR (r.group_id IS NOT NULL AND EXISTS (SELECT 1 FROM ${run.members} g WHERE g.group_id = r.group_id AND g.user_id = ${userId} AND g.status = 'activo')))
      ORDER BY (r.status = 'terminada'), coalesce(r.starts_at, r.created_at) DESC
      LIMIT 100`,
    );
    return list.map((r) => ({ id: r.id, tipo: r.kind, titulo: r.title, dados: eventData(r.kind, r.data ?? {}), estado: r.status, visibilidade: r.visibility, grupoId: r.group_id, comeca: iso(r.starts_at), participantes: r.n, euEstado: r.my_status, dono: r.owner_id === userId }));
  }

  async create(userId: string, b: { tipo: RoomKind; titulo: string; dados: Record<string, unknown>; visibilidade: 'publica' | 'grupo' | 'convite'; grupoId?: string; comeca?: string; convidados: string[]; estado?: 'rascunho' | 'aberta' }) {
    validateRoomData(b.tipo, b.dados);
    if (b.grupoId && !(await this.isGroupMember(this.db, userId, b.grupoId))) throw forbidden('Só membros do grupo criam salas no grupo.');
    if (b.visibilidade === 'grupo' && !b.grupoId) throw new DomainError('PEDIDO_INVALIDO', 'Escolhe o grupo.');
    const id = uuidv7(this.clock.now().getTime());
    await this.database.tx(async (tx) => {
      await tx.execute(sql`
        INSERT INTO rooms (id, kind, owner_id, group_id, title, data, status, visibility, starts_at)
        VALUES (${id}, ${b.tipo}, ${userId}, ${b.grupoId ?? null}, ${b.titulo}, ${JSON.stringify(b.dados)}::jsonb, ${b.estado ?? 'aberta'}, ${b.visibilidade}, ${b.comeca ?? null})`);
      await tx.execute(sql`INSERT INTO room_members (room_id, user_id, role, status) VALUES (${id}, ${userId}, 'organizador', 'inscrito')`);
      await this.inviteIn(tx, userId, id, b.titulo, b.convidados);
    });
    return this.get(userId, id);
  }

  async inviteIn(ex: Exec, userId: string, roomId: string, title: string, ids: string[]) {
    const me = await one<{ name: string }>(ex, sql`SELECT name FROM users WHERE id = ${userId}`);
    for (const other of [...new Set(ids)].filter((x) => x !== userId)) {
      if (!(await one(ex, sql`SELECT 1 FROM users WHERE id = ${other}`))) continue;
      const r = await ex.execute(sql`INSERT INTO room_members (room_id, user_id, status) VALUES (${roomId}, ${other}, 'convidado') ON CONFLICT DO NOTHING RETURNING user_id`);
      const added = Array.isArray(r) ? r.length : (r as { rows: unknown[] }).rows.length;
      if (added) await this.notify.send(ex, other, { kind: 'convite', actorId: userId, title: `${me?.name ?? 'Alguém'} convidou-te`, body: title, link: `/sala?id=${roomId}` });
    }
  }

  async get(userId: string, id: string) {
    const r = await this.room(this.db, id);
    if (!(await this.canView(this.db, userId, r))) throw forbidden('Esta sala é só para convidados.');
    return this.view(r, userId, await this.members(this.db, id), await this.canManage(this.db, userId, r));
  }

  async update(userId: string, id: string, b: { titulo?: string; dados?: Record<string, unknown>; estado?: (typeof ROOM_STATUS)[number]; comeca?: string | null }) {
    const r = await this.room(this.db, id);
    if (!(await this.canManage(this.db, userId, r))) throw forbidden('Só quem organiza muda a sala.');
    if (b.dados) validateRoomData(r.kind, b.dados);
    const data = b.dados ? { ...(r.data ?? {}), ...b.dados } : r.data;
    await this.db.execute(sql`
      UPDATE rooms SET title = ${b.titulo ?? r.title}, data = ${JSON.stringify(data ?? {})}::jsonb, status = ${b.estado ?? r.status},
        starts_at = ${b.comeca === undefined ? r.starts_at : b.comeca}, updated_at = now()
      WHERE id = ${id}`);
    // Corrida em grupo com bolsa: ao terminar, quem chegou primeiro recebe a bolsa menos 10%, cativa 24 h.
    if (b.estado === 'terminada' && r.status !== 'terminada' && r.kind === 'corrida-grupo') await this.settleGroupRun(id, r.title);
    if (b.estado === 'cancelada' && r.status !== 'cancelada') await this.wallet.refund(this.db, 'sala', id, `${r.title} foi cancelada`);
    if (b.estado && b.estado !== r.status && ['a_decorrer', 'cancelada'].includes(b.estado)) {
      const ms = await this.members(this.db, id);
      for (const m of ms) if (m.user_id !== userId) await this.notify.send(this.db, m.user_id, { kind: 'sala', title: b.estado === 'a_decorrer' ? `${r.title} começou` : `${r.title} foi cancelada`, link: `/sala?id=${id}`, urgent: b.estado === 'a_decorrer' });
    }
    return this.get(userId, id);
  }

  private async settleGroupRun(id: string, title: string) {
    await this.database.tx(async (tx) => {
      const ms = await this.members(tx, id);
      const win = ms.filter((m) => Number(m.data?.chegadaS) > 0 && !m.data?.desistiu).sort((a, b) => Number(a.data.chegadaS) - Number(b.data.chegadaS))[0];
      const held = await this.wallet.heldTotal(tx, 'sala', id);
      if (!held.total) return;
      if (!win) {
        await this.wallet.refund(tx, 'sala', id, `${title}: ninguém chegou`);
        return;
      }
      const pot = await this.wallet.releaseHolds(tx, 'sala', id);
      const prize = pot - Math.round(pot * 0.1);
      const at = this.clock.now();
      await this.wallet.entry(tx, `u:${win.user_id}`, prize, 'cativo', 'premio', 'Prémio', `${title} · 1.º lugar`, { roomId: id, releaseAt: new Date(at.getTime() + 24 * 3600_000) });
      await tx.execute(sql`UPDATE rooms SET data = data || ${JSON.stringify({ publicado: at.toISOString(), bolsaFinal: pot, vencedor: win.user_id })}::jsonb WHERE id = ${id}`);
      await this.notify.send(tx, win.user_id, { kind: 'dinheiro', title: `Ganhaste a bolsa: ${prize} Kz`, body: `${title}. Fica disponível em 24 h.`, link: '/carteira' });
    });
  }

  async join(userId: string, id: string, b: { equipa?: string; codigo?: string }) {
    const r = await this.room(this.db, id);
    const invited = await one<{ status: string }>(this.db, sql`SELECT status FROM ${run.participants} room_members WHERE room_id = ${id} AND user_id = ${userId}`);
    if (!invited && !(await this.canView(this.db, userId, r)) && b.codigo !== String((r.data as { codigo?: string }).codigo ?? '')) throw forbidden('Esta sala é só para convidados.');
    if (['terminada', 'cancelada'].includes(r.status)) throw new DomainError('SALA_FECHADA', 'Esta sala já fechou.', 409);
    const vagas = Number((r.data as { vagas?: number }).vagas ?? 0);
    if (vagas && !invited) {
      const c = await one<{ n: number }>(this.db, sql`SELECT count(*)::int AS n FROM ${run.participants} room_members WHERE room_id = ${id} AND status IN ('inscrito', 'pago', 'pronto')`);
      if ((c?.n ?? 0) >= vagas) throw new DomainError('SEM_VAGAS', 'Já não há vagas.', 409);
    }
    await this.db.execute(sql`
      INSERT INTO room_members (room_id, user_id, status, team) VALUES (${id}, ${userId}, 'inscrito', ${b.equipa ?? null})
      ON CONFLICT (room_id, user_id) DO UPDATE SET status = CASE WHEN room_members.status IN ('pago', 'pronto') THEN room_members.status ELSE 'inscrito' END, team = coalesce(${b.equipa ?? null}, room_members.team)`);
    if (r.owner_id !== userId) {
      const me = await one<{ name: string }>(this.db, sql`SELECT name FROM users WHERE id = ${userId}`);
      await this.notify.send(this.db, r.owner_id, { kind: 'sala', title: `${me?.name ?? 'Alguém'} entrou`, body: r.title, link: `/sala?id=${id}` });
    }
    return this.get(userId, id);
  }

  /**
   * Sair (ou recusar o convite). Quem já pagou recebe a entrada de volta: inteira se faltarem 24 h ou mais
   * para a partida, se o desafio foi adiado e ainda está no prazo para sair, ou se ainda não tem data;
   * metade depois disso (GV10). A outra metade fica na bolsa.
   */
  async leave(userId: string, id: string, refuse: boolean) {
    const r = await this.room(this.db, id);
    if (r.owner_id === userId) throw new DomainError('PEDIDO_INVALIDO', 'Quem organiza cancela a sala em vez de sair.');
    if (r.status === 'a_decorrer') throw new DomainError('PEDIDO_INVALIDO', 'A partida já começou: desiste no ecrã da corrida.', 409);
    const now = this.clock.now().getTime();
    const adiada = (r.data as { adiada?: { sairAte?: string } }).adiada;
    const starts = r.starts_at ? new Date(r.starts_at).getTime() : null;
    const full = !starts || starts - now >= 24 * 3600_000 || (!!adiada?.sairAte && now <= new Date(adiada.sairAte).getTime());
    let devolvido = 0;
    await this.database.tx(async (tx) => {
      await tx.execute(sql`UPDATE room_members SET status = ${refuse ? 'recusado' : 'saiu'}, updated_at = now() WHERE room_id = ${id} AND user_id = ${userId}`);
      devolvido = await this.wallet.refund(tx, 'sala', id, r.title, { beneficiaryId: userId, share: full ? 1 : 0.5 });
    });
    return { ok: true, devolvido };
  }

  /** GV12 · Convida grupos: os admins de cada grupo recebem o convite e respondem pela equipa. */
  async inviteGroups(userId: string, id: string, groupIds: string[]) {
    const r = await this.room(this.db, id);
    if (!(await this.canManage(this.db, userId, r))) throw forbidden('Só quem organiza convida grupos.');
    const data = (r.data ?? {}) as { grupos?: { id: string; nome: string; estado: string }[] };
    const list = [...(data.grupos ?? [])];
    for (const gid of [...new Set(groupIds)]) {
      const g = await one<{ name: string }>(this.db, sql`SELECT name FROM ${run.groups} groups WHERE id = ${gid}`);
      if (!g) continue;
      if (!list.some((x) => x.id === gid)) list.push({ id: gid, nome: g.name, estado: 'convidado' });
      const admins = await rows<{ user_id: string }>(this.db, sql`SELECT user_id FROM group_members WHERE group_id = ${gid} AND role IN ('dono', 'admin', 'capitao') AND status = 'activo'`);
      await this.inviteIn(this.db, userId, id, r.title, admins.map((a) => a.user_id));
      await this.db.execute(sql`UPDATE room_members SET team = coalesce(team, ${gid}) WHERE room_id = ${id} AND user_id = ANY(${'{' + admins.map((a) => a.user_id).join(',') + '}'}::uuid[])`);
    }
    await this.db.execute(sql`UPDATE rooms SET data = ${JSON.stringify({ ...data, grupos: list })}::jsonb, updated_at = now() WHERE id = ${id}`);
    return this.get(userId, id);
  }

  /** GV12/GV13 · O admin do grupo responde pela equipa: aceita, recusa ou faz contraproposta. */
  async groupAnswer(userId: string, id: string, gid: string, b: { resposta: 'aceite' | 'recusado' | 'contraproposta'; proposta?: Record<string, unknown> }) {
    const r = await this.room(this.db, id);
    if (!(await this.isGroupMember(this.db, userId, gid, true))) throw forbidden('Só o admin do grupo pode responder.');
    const data = (r.data ?? {}) as { grupos?: { id: string; nome: string; estado: string; proposta?: unknown }[] };
    const list = (data.grupos ?? []).map((g) => (g.id === gid ? { ...g, estado: b.resposta, proposta: b.proposta ?? null, por: userId } : g));
    if (!list.some((g) => g.id === gid)) throw notFound('Convite para este grupo');
    await this.db.execute(sql`UPDATE rooms SET data = ${JSON.stringify({ ...data, grupos: list })}::jsonb, updated_at = now() WHERE id = ${id}`);
    if (b.resposta === 'aceite') {
      await this.db.execute(sql`
        INSERT INTO room_members (room_id, user_id, status, team, role) VALUES (${id}, ${userId}, 'inscrito', ${gid}, 'participante')
        ON CONFLICT (room_id, user_id) DO UPDATE SET status = CASE WHEN room_members.status IN ('pago', 'pronto') THEN room_members.status ELSE 'inscrito' END, team = ${gid}`);
    }
    const me = await one<{ name: string }>(this.db, sql`SELECT name FROM users WHERE id = ${userId}`);
    const g = list.find((x) => x.id === gid)!;
    await this.notify.send(this.db, r.owner_id, { kind: 'sala', title: `${g.nome}: ${b.resposta === 'aceite' ? 'aceitou' : b.resposta === 'recusado' ? 'recusou' : 'fez uma contraproposta'}`, body: `${me?.name ?? ''} · ${r.title}`, link: `/sala?id=${id}` });
    return this.get(userId, id);
  }

  async invite(userId: string, id: string, ids: string[], team?: string) {
    const r = await this.room(this.db, id);
    if (!(await this.canView(this.db, userId, r))) throw forbidden();
    await this.inviteIn(this.db, userId, id, r.title, ids);
    // GvG: o admin convida membros do seu grupo para a equipa do grupo.
    if (team && r.kind === 'gvg' && (await this.isGroupMember(this.db, userId, team, true))) {
      await this.db.execute(sql`UPDATE room_members SET team = coalesce(team, ${team}) WHERE room_id = ${id} AND user_id = ANY(${'{' + ids.join(',') + '}'}::uuid[])`);
    }
    return this.get(userId, id);
  }

  /** Quem organiza muda papel, estado e equipa; cada um muda o próprio estado (pronto, pago) e dados (ordem, poder…). */
  async member(userId: string, id: string, otherId: string, b: { papel?: string; estado?: (typeof MEMBER_STATUS)[number]; equipa?: string | null; dados?: Record<string, unknown> }) {
    const r = await this.room(this.db, id);
    const manage = await this.canManage(this.db, userId, r);
    const m0 = await one<{ team: string | null }>(this.db, sql`SELECT team FROM ${run.participants} room_members WHERE room_id = ${id} AND user_id = ${otherId}`);
    // Grupo vs Grupo: o admin do grupo gere a própria equipa (funções e reservas), sem confirmar pagamentos.
    const teamAdmin = !manage && r.kind === 'gvg' && !!m0?.team && /^[0-9a-f-]{36}$/.test(m0.team) && (await this.isGroupMember(this.db, userId, m0.team, true));
    if (!manage && !teamAdmin && otherId !== userId) throw forbidden('Só quem organiza muda os outros participantes.');
    // Quem participa escolhe o seu lado (fugitivo, perseguidor, reserva) mas não se dá cargos nem se marca como pago.
    if (!manage && b.papel && !(teamAdmin ? [...SELF_ROLES, 'piloto', 'copiloto', 'titular'] : SELF_ROLES).includes(b.papel)) throw forbidden('Só quem organiza dá papéis.');
    if (!manage && b.estado === 'pago') throw forbidden('Só quem organiza confirma pagamentos.');
    const m = await one<{ data: Record<string, unknown>; status: string; role: string; team: string | null }>(this.db, sql`SELECT data, status, role, team FROM ${run.participants} room_members WHERE room_id = ${id} AND user_id = ${otherId}`);
    if (!m) throw notFound('Participante');
    if (b.dados) validateParticipant(r.kind, b.dados, r.data);
    const data = b.dados ? { ...(m.data ?? {}), ...b.dados } : m.data;
    await this.db.execute(sql`
      UPDATE room_members SET role = ${b.papel ?? m.role}, status = ${b.estado ?? m.status}, team = ${b.equipa === undefined ? m.team : b.equipa}, data = ${JSON.stringify(data ?? {})}::jsonb
      WHERE room_id = ${id} AND user_id = ${otherId}`);
    return this.get(userId, id);
  }

  /* ───────── conversas ───────── */

  /** Valida a chave e diz se posso ler e escrever. */
  private async convAccess(ex: Exec, userId: string, conv: string) {
    const [kind, a, b] = conv.split(':');
    const isUuid = (s?: string) => !!s && /^[0-9a-f-]{36}$/i.test(s);
    if (kind === 'grupo' && isUuid(a)) {
      if (!(await this.isGroupMember(ex, userId, a!))) throw forbidden('Só os membros do grupo vêem o chat.');
      return;
    }
    if (kind === 'sala' && isUuid(a)) {
      const r = await this.room(ex, a!);
      if (!(await this.canView(ex, userId, r))) throw forbidden();
      return;
    }
    if (kind === 'dm' && isUuid(a) && isUuid(b)) {
      if (a !== userId && b !== userId) throw forbidden();
      if (a! >= b!) throw new DomainError('PEDIDO_INVALIDO', 'Conversa inválida.');
      if (!(await one(ex, sql`SELECT 1 FROM users WHERE id = ${a === userId ? b! : a!}`))) throw notFound('Atleta');
      if (await blockedBetween(ex, a!, b!)) throw forbidden('Esta conversa está bloqueada.');
      return;
    }
    if ((kind === 'pub' || kind === 'act') && isUuid(a)) {
      type Target = { user_id: string; visibility: string; group_id?:string|null };
      const target = kind === 'pub'
        ? await one<Target>(ex, sql`SELECT user_id, visibility, group_id FROM ${run.posts} posts WHERE id = ${a!}`)
        : await one<Target>(ex, sql`SELECT user_id, visibility FROM ${run.activities} activities WHERE id = ${a!}`);
      if (!target || (target.group_id && !(await this.isGroupMember(ex,userId,target.group_id))) || !canSee(await relation(ex, userId, target.user_id), target.visibility)
        || await blockedBetween(ex, userId, target.user_id)) throw notFound(kind === 'pub' ? 'Publicação' : 'Corrida');
      return;
    }
    throw new DomainError('PEDIDO_INVALIDO', 'Conversa inválida.');
  }

  static dm(a: string, b: string) {
    return a < b ? `dm:${a}:${b}` : `dm:${b}:${a}`;
  }

  async messages(userId: string, conv: string, before?: string) {
    await this.convAccess(this.db, userId, conv);
    const list = await rows<{ id: string; author_id: string; name: string; color: string; photo: string | null; kind: string; body: string; data: Record<string, unknown>; created_at: string }>(
      this.db,
      sql`
      SELECT m.id, m.author_id, u.name, u.color, u.photo, m.kind, m.body, m.data, m.created_at
      FROM messages m JOIN users u ON u.id = m.author_id
      WHERE m.conv = ${conv} AND NOT m.hidden AND (${before ?? null}::timestamptz IS NULL OR m.created_at < ${before ?? null})
      ORDER BY m.created_at DESC LIMIT 60`,
    );
    const now = this.clock.now().toISOString();
    await this.db.execute(sql`INSERT INTO conv_reads (user_id, conv, read_at) VALUES (${userId}, ${conv}, ${now}) ON CONFLICT (user_id, conv) DO UPDATE SET read_at = ${now}`);
    return list.reverse().map((m) => ({ id: m.id, autorId: m.author_id, nome: m.name, cor: m.color, foto: m.photo, tipo: m.kind, texto: m.body, dados: m.data ?? {}, em: iso(m.created_at), eu: m.author_id === userId }));
  }

  async send(userId: string, conv: string, b: { tipo: (typeof MSG_KINDS)[number]; texto: string; dados: Record<string, unknown> }) {
    await this.convAccess(this.db, userId, conv);
    if (!b.texto.trim() && !Object.keys(b.dados).length) throw new DomainError('PEDIDO_INVALIDO', 'Mensagem vazia.');
    // "Só amigos me escrevem" (RP0): quem não é amigo não começa conversa.
    if (conv.startsWith('dm:')) {
      const [, x, y] = conv.split(':');
      const other = x === userId ? y! : x!;
      const o = await one<{ dm_friends_only: boolean; friends: boolean }>(this.db, sql`
        SELECT u.dm_friends_only, (EXISTS (SELECT 1 FROM follows WHERE follower_id = ${userId} AND followee_id = ${other}) AND EXISTS (SELECT 1 FROM follows WHERE follower_id = ${other} AND followee_id = ${userId})) AS friends
        FROM users u WHERE u.id = ${other}`);
      if (o?.dm_friends_only && !o.friends) throw forbidden('Esta pessoa só recebe mensagens de amigos.');
    }
    // Suspenso no grupo: sai do chat até lá.
    if (conv.startsWith('grupo:') && (await one(this.db, sql`SELECT 1 FROM ${run.members} group_members WHERE group_id = ${conv.slice(6)} AND user_id = ${userId} AND suspended_until > ${this.clock.now().toISOString()}`))) throw forbidden('Estás suspenso neste grupo.');
    const id = uuidv7(this.clock.now().getTime());
    const at = this.clock.now().toISOString();
    await this.db.execute(sql`INSERT INTO messages (id, conv, author_id, kind, body, data, created_at) VALUES (${id}, ${conv}, ${userId}, ${b.tipo}, ${b.texto}, ${JSON.stringify(b.dados)}::jsonb, ${at})`);
    await this.db.execute(sql`INSERT INTO conv_reads (user_id, conv, read_at) VALUES (${userId}, ${conv}, ${at}) ON CONFLICT (user_id, conv) DO UPDATE SET read_at = ${at}`);
    // Avisos: mensagem directa, comentário na minha actividade e alertas do grupo.
    const me = await one<{ name: string }>(this.db, sql`SELECT name FROM users WHERE id = ${userId}`);
    const [kind, a, c] = conv.split(':');
    if (kind === 'dm') {
      const other = a === userId ? c! : a!;
      await this.notify.send(this.db, other, { kind: 'mensagem', title: `${me?.name}: ${b.texto.slice(0, 60)}`, link: `/mensagens?com=${userId}`, dedupeKey: `dm:${id}` });
    } else if (kind === 'pub') {
      const owner = await one<{ user_id: string }>(this.db, sql`SELECT user_id FROM ${run.posts} posts WHERE id = ${a!}`);
      if (owner && owner.user_id !== userId) await this.notify.send(this.db, owner.user_id, { kind: 'comentario', actorId: userId, title: `${me?.name} comentou`, body: b.texto.slice(0, 80), link: `/publicacao?id=${a}` });
    } else if (kind === 'act') {
      const owner = await one<{ user_id: string }>(this.db, sql`SELECT user_id FROM ${run.activities} activities WHERE id = ${a!}`);
      if (owner && owner.user_id !== userId) await this.notify.send(this.db, owner.user_id, { kind: 'comentario', actorId: userId, title: `${me?.name} comentou`, body: b.texto.slice(0, 80), link: `/comentarios?id=${a}` });
    } else if (kind === 'grupo' && (b.tipo === 'alerta' || b.tipo === 'cobranca')) {
      const ms = await rows<{ user_id: string }>(this.db, sql`SELECT user_id FROM group_members WHERE group_id = ${a!} AND status = 'activo' AND user_id <> ${userId}`);
      for (const m of ms) await this.notify.send(this.db, m.user_id, { kind: b.tipo, title: b.tipo === 'alerta' ? `Alerta de ${me?.name}` : `Cobrança: ${b.texto.slice(0, 50)}`, body: b.tipo === 'alerta' ? b.texto : undefined, link: `/grupo-chat?id=${a}`, urgent: b.tipo === 'alerta' });
    }
    return { id, em: at };
  }

  /** PF3 · As minhas conversas: grupos, salas onde estou e mensagens directas, com as por ler. */
  async conversations(userId: string) {
    const list = await rows<{ conv: string; body: string; kind: string; author: string; created_at: string; unread: number; title: string | null; other_id: string | null; other_color: string | null; other_photo: string | null }>(
      this.db,
      sql`
      WITH mine AS (
        SELECT 'grupo:' || g.group_id AS conv, gr.name AS title FROM group_members g JOIN ${run.groups} gr ON gr.id = g.group_id WHERE g.user_id = ${userId} AND g.status = 'activo'
        UNION SELECT 'sala:' || m.room_id, r.title FROM ${run.participants} m JOIN ${run.rooms} r ON r.id = m.room_id WHERE m.user_id = ${userId} AND m.status NOT IN ('recusado', 'saiu')
        UNION SELECT DISTINCT conv, NULL FROM messages WHERE conv LIKE 'dm:%' AND (conv LIKE ${'dm:' + userId + ':%'} OR conv LIKE ${'dm:%:' + userId})
      ), last AS (
        SELECT DISTINCT ON (m.conv) m.conv, m.body, m.kind, u.name AS author, m.created_at
        FROM messages m JOIN users u ON u.id = m.author_id WHERE m.conv IN (SELECT conv FROM mine) ORDER BY m.conv, m.created_at DESC
      )
      SELECT mine.conv, mine.title, l.body, l.kind, l.author, l.created_at,
        (SELECT count(*)::int FROM messages x WHERE x.conv = mine.conv AND x.author_id <> ${userId}
           AND x.created_at > coalesce((SELECT read_at FROM conv_reads r WHERE r.user_id = ${userId} AND r.conv = mine.conv), 'epoch')) AS unread,
        o.id AS other_id, o.name AS other_name, o.color AS other_color, o.photo AS other_photo
      FROM mine JOIN last l ON l.conv = mine.conv
      LEFT JOIN users o ON mine.conv LIKE 'dm:%' AND o.id::text = CASE WHEN split_part(mine.conv, ':', 2) = ${userId} THEN split_part(mine.conv, ':', 3) ELSE split_part(mine.conv, ':', 2) END
      ORDER BY l.created_at DESC LIMIT 80`,
    );
    return list.map((c: any) => ({ chave: c.conv, tipo: c.conv.split(':')[0], titulo: c.title ?? c.other_name ?? 'Conversa', ultima: c.kind === 'texto' ? c.body : `${c.kind === 'alerta' ? 'Alerta' : c.kind === 'cobranca' ? 'Cobrança' : c.kind === 'proposta' ? 'Proposta' : 'Mensagem'}: ${c.body}`, autor: c.author, em: iso(c.created_at), porLer: c.unread, atletaId: c.other_id, cor: c.other_color, foto: c.other_photo }));
  }

  async unread(userId: string) {
    const c = await this.conversations(userId);
    return { porLer: c.reduce((s, x) => s + x.porLer, 0) };
  }

  /* ───────── membros do grupo (GR6) ───────── */
  async groupMembers(userId: string, groupId: string) {
    if (!(await this.isGroupMember(this.db, userId, groupId))) throw forbidden('Só os membros do grupo vêem a lista.');
    const list = await rows<{ user_id: string; name: string; color: string; photo: string | null; role: string; since: string; acts: number }>(
      this.db,
      sql`
      SELECT m.user_id, u.name, u.color, u.photo, m.role, m.created_at AS since,
        (SELECT count(*)::int FROM ${run.activities} a WHERE a.user_id = m.user_id AND a.started_at > ${new Date(this.clock.now().getTime() - 7 * 86_400_000).toISOString()}) AS acts
      FROM group_members m JOIN users u ON u.id = m.user_id
      WHERE m.group_id = ${groupId} AND m.status = 'activo'
      ORDER BY CASE m.role WHEN 'dono' THEN 0 WHEN 'admin' THEN 1 WHEN 'tesoureiro' THEN 2 WHEN 'capitao' THEN 3 WHEN 'treinador' THEN 4 ELSE 5 END, u.name`,
    );
    return list.map((m) => ({ atletaId: m.user_id, nome: m.name, cor: m.color, foto: m.photo, papel: m.role, desde: iso(m.since), actividadesSemana: m.acts, eu: m.user_id === userId }));
  }
  async setGroupRole(userId: string, groupId: string, otherId: string, role: 'admin' | 'membro') {
    if (!(await this.isGroupMember(this.db, userId, groupId, true))) throw forbidden('Só quem gere o grupo muda funções.');
    const m = await one<{ role: string }>(this.db, sql`SELECT role FROM ${run.members} group_members WHERE group_id = ${groupId} AND user_id = ${otherId} AND status = 'activo'`);
    if (!m) throw notFound('Membro');
    if (m.role === 'dono') throw forbidden('Quem criou o grupo continua dono.');
    await this.db.execute(sql`UPDATE group_members SET role = ${role} WHERE group_id = ${groupId} AND user_id = ${otherId}`);
    return this.groupMembers(userId, groupId);
  }

  /* ───────── conta para receber (A8b) ───────── */
  async payout(userId: string) {
    const u = await one<{ payout: Record<string, string> | null; name: string }>(this.db, sql`SELECT payout, name FROM users WHERE id = ${userId}`);
    return u?.payout ?? { iban: '', titular: u?.name ?? '', banco: '' };
  }
  async setPayout(userId: string, b: { iban: string; titular: string; banco: string }) {
    await this.db.execute(sql`UPDATE users SET payout = ${JSON.stringify(b)}::jsonb WHERE id = ${userId}`);
    return b;
  }
}
