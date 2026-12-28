import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Clock } from '../common/clock.js';
import { uuidv7 } from '../common/ids.js';
import { one, type Exec } from '../db/database.js';
import { levelOf, POINTS, type PointsReason } from '../domain/rules.js';

/**
 * Livro de pontos (RW1). Cada movimento é uma linha imutável e única por
 * (pessoa, motivo, referência), por isso dar pontos duas vezes pelo mesmo facto
 * não tem efeito (RN-T61).
 */
@Injectable()
export class PointsService {
  constructor(private readonly clock: Clock) {}

  async award(ex: Exec, userId: string, reason: Exclude<PointsReason, 'troca'>, ref: string): Promise<number> {
    const delta = POINTS[reason];
    const r = await ex.execute(sql`
      INSERT INTO points_ledger (id, user_id, delta, reason, ref, created_at)
      VALUES (${uuidv7()}, ${userId}, ${delta}, ${reason}, ${ref}, ${this.clock.now().toISOString()})
      ON CONFLICT (user_id, reason, ref) DO NOTHING RETURNING id`);
    const inserted = Array.isArray(r) ? r.length : ((r as { rows: unknown[] }).rows?.length ?? 0);
    return inserted ? delta : 0;
  }

  async spend(ex: Exec, userId: string, amount: number, ref: string) {
    await ex.execute(sql`INSERT INTO points_ledger (id, user_id, delta, reason, ref, created_at) VALUES (${uuidv7()}, ${userId}, ${-amount}, 'troca', ${ref}, ${this.clock.now().toISOString()})`);
  }

  async summary(ex: Exec, userId: string) {
    const s = await one<{ balance: number; earned: number }>(ex, sql`
      SELECT coalesce(sum(delta), 0)::int AS balance, coalesce(sum(delta) FILTER (WHERE delta > 0), 0)::int AS earned
      FROM points_ledger WHERE user_id = ${userId}`);
    return { pontos: s!.balance, ganhos: s!.earned, ...levelOf(s!.earned) };
  }
}
