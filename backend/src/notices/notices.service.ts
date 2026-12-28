import { Inject, Injectable } from '@nestjs/common';
import { and, countDistinct, desc, eq, isNull, sql } from 'drizzle-orm';
import { type AuthCtx } from '../auth/context.js';
import { Clock } from '../common/clock.js';
import { conflict, forbidden, notFound } from '../common/errors.js';
import { uuidv7 } from '../common/ids.js';
import { AuditService } from '../core/audit.service.js';
import { DATABASE, type Database, type Tx } from '../db/database.js';
import { members, noticeDeliveries as delivery, notices, staff, users, type NoticeProfile, type NoticeTarget } from '../db/schema.js';

type Input = { destino: NoticeTarget; prioridade: 'normal' | 'urgente'; texto: string; contexto?: string | null };
const fields = {
  id: notices.id, destino: notices.target, prioridade: notices.priority, texto: notices.message,
  autor: notices.senderName, criadoEm: notices.createdAt, contexto: notices.context,
};
const joinNotice = and(eq(delivery.orgId, notices.orgId), eq(delivery.noticeId, notices.id));
const mine = (ctx: AuthCtx, profile: NoticeProfile) =>
  and(eq(delivery.orgId, ctx.orgId), eq(delivery.userId, ctx.userId), eq(delivery.profile, profile));

@Injectable()
export class NoticesService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly clock: Clock,
    private readonly audit: AuditService,
  ) {}

  // A assinatura do token não garante que o vínculo se mantenha activo. Mesmo o
  // dono só pode abrir entregas do seu próprio perfil, sem delegação implícita.
  private forProfile<T>(ctx: AuthCtx, profile: NoticeProfile, fn: (tx: Tx) => Promise<T>) {
    if (!ctx.roles.includes(profile)) throw forbidden();
    return this.database.withOrg(ctx, async (tx) => {
      if (profile === 'membro') {
        if (!ctx.memberId) throw forbidden();
        const [own] = await tx.select({ id: members.id }).from(members).where(and(
          eq(members.orgId, ctx.orgId), eq(members.userId, ctx.userId), eq(members.id, ctx.memberId),
        )).for('share');
        if (!own) throw forbidden();
      } else {
        const [active] = await tx.select({ id: staff.id }).from(staff).where(and(
          eq(staff.orgId, ctx.orgId), eq(staff.userId, ctx.userId), eq(staff.role, profile), eq(staff.active, true),
        )).for('share');
        if (!active) throw forbidden();
      }
      return fn(tx);
    });
  }

  send(ctx: AuthCtx, input: Input) {
    return this.forProfile(ctx, 'dono', async (tx) => {
      const [actor] = await tx.select({ name: users.name }).from(users).where(eq(users.id, ctx.userId));
      const id = uuidv7();
      await tx.insert(notices).values({
        id, orgId: ctx.orgId, senderId: ctx.userId, senderName: actor.name,
        target: input.destino, priority: input.prioridade, message: input.texto,
        context: input.contexto ?? null, createdAt: this.clock.now(),
      });

      // Materializar só as contas com o perfil no momento do envio. Uma pessoa
      // com vários perfis recebe em cada um, mas conta uma única vez no histórico.
      if (input.destino === 'membro') {
        await tx.execute(sql`
          INSERT INTO notice_deliveries(org_id, notice_id, user_id, profile)
          SELECT DISTINCT org_id, ${id}::uuid, user_id, 'membro' FROM members
          WHERE org_id = ${ctx.orgId} AND user_id IS NOT NULL`);
      } else {
        const match = input.destino === 'equipa'
          ? sql`role IN ('rececao','financas','pt','dt')`
          : sql`role = ${input.destino}`;
        await tx.execute(sql`
          INSERT INTO notice_deliveries(org_id, notice_id, user_id, profile)
          SELECT org_id, ${id}::uuid, user_id, role FROM staff
          WHERE org_id = ${ctx.orgId} AND active AND ${match}`);
      }
      const [sent] = await this.history(tx, ctx, id);
      if (!sent) throw conflict('SEM_DESTINATARIOS', 'Não há contas com este perfil para receber o aviso.');
      await this.audit.record(tx, ctx, 'aviso.enviado', 'notice', id, {
        destino: input.destino, prioridade: input.prioridade, total: sent.total, contexto: input.contexto ?? null,
      });
      return sent;
    });
  }

  private history(tx: Tx, ctx: AuthCtx, id?: string) {
    return tx.select({
      ...fields, total: countDistinct(delivery.userId),
      lidos: sql<number>`count(distinct ${delivery.userId}) filter (where ${delivery.readAt} is not null)`.mapWith(Number),
    }).from(notices).innerJoin(delivery, joinNotice)
      .where(and(eq(notices.orgId, ctx.orgId), eq(notices.senderId, ctx.userId), id ? eq(notices.id, id) : undefined))
      .groupBy(notices.id).orderBy(desc(notices.createdAt), desc(notices.id));
  }

  sent(ctx: AuthCtx) {
    return this.forProfile(ctx, 'dono', (tx) => this.history(tx, ctx));
  }

  list(ctx: AuthCtx, profile: NoticeProfile) {
    return this.forProfile(ctx, profile, async (tx) => {
      const avisos = await tx.select({ ...fields, lidoEm: delivery.readAt })
        .from(delivery).innerJoin(notices, joinNotice).where(mine(ctx, profile))
        .orderBy(desc(notices.createdAt), desc(notices.id));
      return { avisos, naoLidos: avisos.filter((a) => !a.lidoEm).length };
    });
  }

  detail(ctx: AuthCtx, profile: NoticeProfile, id: string, mark = false) {
    return this.forProfile(ctx, profile, async (tx) => {
      const where = and(mine(ctx, profile), eq(delivery.noticeId, id));
      // A primeira leitura é definitiva, mesmo se o cliente repetir o pedido.
      if (mark) await tx.update(delivery).set({ readAt: this.clock.now() }).where(and(where, isNull(delivery.readAt)));
      const [item] = await tx.select({ ...fields, lidoEm: delivery.readAt })
        .from(delivery).innerJoin(notices, joinNotice).where(where);
      if (!item) throw notFound('Aviso');
      return item;
    });
  }

  markAll(ctx: AuthCtx, profile: NoticeProfile) {
    return this.forProfile(ctx, profile, async (tx) => {
      const changed = await tx.update(delivery).set({ readAt: this.clock.now() })
        .where(and(mine(ctx, profile), isNull(delivery.readAt))).returning({ id: delivery.noticeId });
      return { marcados: changed.length };
    });
  }
}
