import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { run } from '../db/running.js';
import { Clock } from '../common/clock.js';
import { DomainError, forbidden, notFound } from '../common/errors.js';
import { uuidv7 } from '../common/ids.js';
import { NotifyService } from '../core/notify.service.js';
import { DATABASE, one, rows, type Database, type Exec } from '../db/database.js';
import { can, type Perm } from '../groups/roles.js';
import { WalletService } from '../wallet/wallet.service.js';

const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : null);
export const REASONS = ['assedio', 'batota', 'conta_falsa', 'fraude', 'improprio', 'outro'] as const;
const REASON_LABEL: Record<string, string> = { assedio: 'Assédio ou insultos', batota: 'Batota', conta_falsa: 'Conta falsa', fraude: 'Fraude', improprio: 'Conteúdo impróprio', outro: 'Outro' };

/** Está bloqueado entre os dois (em qualquer sentido)? */
export async function blockedBetween(ex: Exec, a: string, b: string) {
  return !!(await one(ex, sql`SELECT 1 FROM blocks WHERE kind = 'bloqueio' AND ((user_id = ${a} AND other_id = ${b}) OR (user_id = ${b} AND other_id = ${a}))`));
}

/**
 * Bloquear, silenciar e denunciar (RP0–RP3). A denúncia é anónima para quem é denunciado.
 * Mensagens denunciadas num grupo ficam escondidas até um admin decidir; batota e fraude
 * vão também para a equipa MUNTU.
 */
@Injectable()
export class ModerationService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly clock: Clock,
    private readonly notify: NotifyService,
    private readonly wallet: WalletService,
  ) {}

  private get db() {
    return this.database.db;
  }

  async block(userId: string, otherId: string, kind: 'bloqueio' | 'silencio') {
    if (userId === otherId) throw new DomainError('PEDIDO_INVALIDO', 'Não te podes bloquear a ti.');
    if (!(await one(this.db, sql`SELECT 1 FROM users WHERE id = ${otherId}`))) throw notFound('Atleta');
    let cancelled = 0;
    await this.database.tx(async (tx) => {
      await tx.execute(sql`INSERT INTO blocks (user_id, other_id, kind) VALUES (${userId}, ${otherId}, ${kind}) ON CONFLICT DO NOTHING`);
      if (kind !== 'bloqueio') return;
      await tx.execute(sql`DELETE FROM follows WHERE (follower_id = ${userId} AND followee_id = ${otherId}) OR (follower_id = ${otherId} AND followee_id = ${userId})`);
      // Duelos ainda por correr entre os dois ficam suspensos, com as entradas devolvidas (RP2).
      const duels = await rows<{ id: string; title: string }>(tx, sql`
        SELECT r.id, r.title FROM ${run.rooms} r
        WHERE r.kind IN ('desafio', 'foge') AND r.status IN ('rascunho', 'aberta')
          AND EXISTS (SELECT 1 FROM ${run.participants} m WHERE m.room_id = r.id AND m.user_id = ${userId} AND m.status NOT IN ('recusado', 'saiu'))
          AND EXISTS (SELECT 1 FROM ${run.participants} m WHERE m.room_id = r.id AND m.user_id = ${otherId} AND m.status NOT IN ('recusado', 'saiu'))
          AND (SELECT count(*) FROM ${run.participants} m WHERE m.room_id = r.id AND m.status NOT IN ('recusado', 'saiu')) = 2`);
      for (const d of duels) {
        await this.wallet.refund(tx, 'sala', d.id, `${d.title} foi suspenso`);
        await tx.execute(sql`UPDATE rooms SET status = 'cancelada', data = data || '{"suspenso": true}'::jsonb WHERE id = ${d.id}`);
        cancelled++;
      }
    });
    return { bloqueado: kind === 'bloqueio', silenciado: kind === 'silencio', desafiosSuspensos: cancelled };
  }

  async unblock(userId: string, otherId: string, kind: 'bloqueio' | 'silencio') {
    await this.db.execute(sql`DELETE FROM blocks WHERE user_id = ${userId} AND other_id = ${otherId} AND kind = ${kind}`);
    return { bloqueado: false };
  }

  async blocks(userId: string) {
    const list = await rows<{ other_id: string; name: string; color: string; kind: string; created_at: string }>(this.db, sql`
      SELECT b.other_id, u.name, u.color, b.kind, b.created_at FROM blocks b JOIN users u ON u.id = b.other_id WHERE b.user_id = ${userId} ORDER BY b.created_at DESC`);
    return list.map((b) => ({ atletaId: b.other_id, nome: b.name, cor: b.color, tipo: b.kind, desde: iso(b.created_at) }));
  }

  /** RP1 · Denunciar um atleta, uma mensagem ou uma publicação. */
  async report(userId: string, b: { alvo: 'atleta' | 'mensagem' | 'publicacao'; id: string; motivo: (typeof REASONS)[number]; texto: string; anexarMensagens: boolean; bloquear: boolean }) {
    let targetUser: string | null = null;
    let groupId: string | null = null;
    const evidence: unknown[] = [];
    if (b.alvo === 'atleta') {
      targetUser = b.id;
      if (!(await one(this.db, sql`SELECT 1 FROM users WHERE id = ${b.id}`))) throw notFound('Atleta');
      if (b.anexarMensagens) {
        const [x, y] = [userId, b.id].sort();
        const msgs = await rows<{ body: string; created_at: string }>(this.db, sql`SELECT body, created_at FROM messages WHERE conv = ${`dm:${x}:${y}`} AND author_id = ${b.id} ORDER BY created_at DESC LIMIT 20`);
        evidence.push(...msgs.map((m) => ({ texto: m.body, em: iso(m.created_at) })));
      }
    } else if (b.alvo === 'mensagem') {
      const m = await one<{ author_id: string; conv: string; body: string }>(this.db, sql`SELECT author_id, conv, body FROM messages WHERE id = ${b.id}`);
      if (!m) throw notFound('Mensagem');
      targetUser = m.author_id;
      evidence.push({ texto: m.body });
      if (m.conv.startsWith('grupo:')) {
        groupId = m.conv.slice(6);
        await this.db.execute(sql`UPDATE messages SET hidden = true WHERE id = ${b.id}`);
      }
    } else {
      const p = await one<{ user_id: string }>(this.db, sql`SELECT user_id FROM ${run.posts} posts WHERE id = ${b.id}`);
      if (!p) throw notFound('Publicação');
      targetUser = p.user_id;
    }
    if (targetUser === userId) throw new DomainError('PEDIDO_INVALIDO', 'Não te podes denunciar a ti.');
    const seq = await one<{ n: string }>(this.db, sql`SELECT nextval('report_seq')::text AS n`);
    const ref = `D-${seq!.n}`;
    const id = uuidv7();
    await this.db.execute(sql`
      INSERT INTO reports (id, ref, reporter_id, target_kind, target_id, target_user_id, group_id, reason, text, evidence)
      VALUES (${id}, ${ref}, ${userId}, ${b.alvo}, ${b.id}, ${targetUser}, ${groupId}, ${b.motivo}, ${b.texto}, ${JSON.stringify(evidence)}::jsonb)`);
    let blocked = null;
    if (b.bloquear && targetUser) blocked = await this.block(userId, targetUser, 'bloqueio');
    if (groupId) {
      const mods = await rows<{ user_id: string; role: string; permissions: Record<string, Perm[]> }>(this.db, sql`
        SELECT m.user_id, m.role, g.permissions FROM group_members m JOIN ${run.groups} g ON g.id = m.group_id WHERE m.group_id = ${groupId} AND m.status = 'activo' AND m.role <> 'membro'`);
      for (const m of mods.filter((x) => can(x.role, 'moderar', x.permissions)))
        await this.notify.send(this.db, m.user_id, { kind: 'grupo', title: 'Nova denúncia no grupo', body: REASON_LABEL[b.motivo], link: `/grupo-denuncias?id=${groupId}` });
    }
    return { id, ref, estado: 'em_analise', respostaAte: new Date(this.clock.now().getTime() + 24 * 3600_000).toISOString(), bloqueado: !!blocked, desafiosSuspensos: blocked?.desafiosSuspensos ?? 0 };
  }

  private async requireMod(groupId: string, userId: string) {
    const m = await one<{ role: string; permissions: Record<string, Perm[]> }>(this.db, sql`
      SELECT m.role, g.permissions FROM group_members m JOIN ${run.groups} g ON g.id = m.group_id WHERE m.group_id = ${groupId} AND m.user_id = ${userId} AND m.status = 'activo'`);
    if (!m || !can(m.role, 'moderar', m.permissions)) throw forbidden('Só quem modera o grupo vê as denúncias.');
  }

  /** RP3 · Denúncias do grupo (abertas e resolvidas). */
  async groupReports(userId: string, groupId: string) {
    await this.requireMod(groupId, userId);
    const list = await rows<{ id: string; ref: string; target_kind: string; target_id: string; target_user_id: string | null; name: string | null; color: string | null; reason: string; text: string; evidence: { texto: string }[]; status: string; action: string | null; created_at: string; n: number; past: number }>(this.db, sql`
      SELECT r.id, r.ref, r.target_kind, r.target_id, r.target_user_id, u.name, u.color, r.reason, r.text, r.evidence, r.status, r.action, r.created_at,
        (SELECT count(*)::int FROM reports x WHERE x.target_id = r.target_id) AS n,
        (SELECT count(*)::int FROM reports x WHERE x.group_id = r.group_id AND x.target_user_id = r.target_user_id AND x.status = 'resolvida') AS past
      FROM reports r LEFT JOIN users u ON u.id = r.target_user_id
      WHERE r.group_id = ${groupId} ORDER BY r.created_at DESC LIMIT 100`);
    const seen = new Set<string>();
    const v = list
      .filter((r) => (seen.has(r.target_id) ? false : (seen.add(r.target_id), true)))
      .map((r) => ({
        id: r.id,
        ref: r.ref,
        tipo: r.target_kind,
        motivo: REASON_LABEL[r.reason] ?? r.reason,
        atleta: r.target_user_id ? { atletaId: r.target_user_id, nome: r.name, cor: r.color } : null,
        texto: r.evidence?.[0]?.texto ?? r.text,
        denuncias: r.n,
        ocorrencia: r.past + 1,
        estado: r.status,
        accao: r.action,
        em: iso(r.created_at),
      }));
    return { abertas: v.filter((r) => r.estado === 'aberta'), resolvidas: v.filter((r) => r.estado !== 'aberta') };
  }

  async decide(userId: string, id: string, action: 'apagar' | 'suspender' | 'remover' | 'arquivar') {
    const r = await one<{ group_id: string | null; target_id: string; target_kind: string; target_user_id: string | null }>(this.db, sql`SELECT group_id, target_id, target_kind, target_user_id FROM reports WHERE id = ${id}`);
    if (!r?.group_id) throw notFound('Denúncia');
    await this.requireMod(r.group_id, userId);
    await this.database.tx(async (tx) => {
      const now = this.clock.now();
      await tx.execute(sql`UPDATE reports SET status = ${action === 'arquivar' ? 'arquivada' : 'resolvida'}, action = ${action}, decided_by = ${userId}, decided_at = ${now.toISOString()} WHERE target_id = ${r.target_id} AND status = 'aberta'`);
      if (r.target_kind === 'mensagem') {
        if (action === 'arquivar') await tx.execute(sql`UPDATE messages SET hidden = false WHERE id = ${r.target_id}`);
        else await tx.execute(sql`UPDATE messages SET hidden = true, body = '' WHERE id = ${r.target_id}`);
      }
      if (!r.target_user_id) return;
      if (action === 'suspender') await tx.execute(sql`UPDATE group_members SET suspended_until = ${new Date(now.getTime() + 7 * 86_400_000).toISOString()} WHERE group_id = ${r.group_id} AND user_id = ${r.target_user_id}`);
      if (action === 'remover') await tx.execute(sql`DELETE FROM group_members WHERE group_id = ${r.group_id} AND user_id = ${r.target_user_id}`);
      if (action !== 'arquivar') {
        const label = { apagar: 'Uma mensagem tua foi apagada e fica no teu histórico.', suspender: 'Estás suspenso 7 dias: sais do chat e dos treinos.', remover: 'Foste removido do grupo. Podes pedir de novo em 30 dias.' }[action];
        await this.notify.send(tx, r.target_user_id, { kind: 'grupo', title: 'Decisão sobre uma denúncia', body: label });
      }
    });
    return this.groupReports(userId, r.group_id);
  }
}
