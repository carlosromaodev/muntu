import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Clock, luandaDate } from '../common/clock.js';
import { uuidv7 } from '../common/ids.js';
import { one, type Exec } from '../db/database.js';
import { decideDelivery, type NotifyPrefs } from '../domain/rules.js';
import { OutboxService } from './outbox.service.js';

/**
 * Avisos (FU10). Cada aviso fica na lista da app; o push respeita o máximo de
 * 3 por dia e o silêncio das 22:00 às 06:00 (RN-T70 a RN-T72).
 */
@Injectable()
export class NotifyService {
  constructor(
    private readonly clock: Clock,
    private readonly outbox: OutboxService,
  ) {}

  async send(ex: Exec, userId: string, n: { kind: string; title: string; body?: string; link?: string; urgent?: boolean; dedupeKey?: string; actorId?: string; inAppOnly?:boolean }) {
    const now = this.clock.now();
    const today = luandaDate(now);
    const u = await one<{ notify: NotifyPrefs }>(ex, sql`SELECT notify FROM users WHERE id = ${userId}`);
    if (!u) return;
    const c = await one<{ n: number }>(ex, sql`SELECT count(*)::int AS n FROM notices WHERE user_id = ${userId} AND day = ${today} AND delivery = 'push'`);
    const d = n.inAppOnly ? {delivery:"so_app" as const,at:now} : decideDelivery(now, u.notify ?? {}, c?.n ?? 0, n.urgent);
    const id = uuidv7(now.getTime());
    await ex.execute(sql`
      INSERT INTO notices (id, user_id, kind, title, body, link, delivery, deliver_at, day, actor_id)
      VALUES (${id}, ${userId}, ${n.kind}, ${n.title}, ${n.body ?? ''}, ${n.link ?? null}, ${d.delivery}, ${d.at.toISOString()}, ${luandaDate(d.at)}, ${n.actorId ?? null})`);
    if (d.delivery === 'push') await this.outbox.enqueue(ex, 'push', userId, n.kind, { title: n.title, body: n.body ?? '', link: n.link ?? null }, { sendAfter: d.at, dedupeKey: n.dedupeKey });
  }
}
