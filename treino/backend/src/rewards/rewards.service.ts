import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Clock } from '../common/clock.js';
import { DomainError, notFound } from '../common/errors.js';
import { uuidv7 } from '../common/ids.js';
import { DATABASE, one, rows, type Database } from '../db/database.js';
import { PointsService } from '../core/points.service.js';
import { POINTS } from '../domain/rules.js';

/** RW1/RW3 · Pontos, nível, catálogo e troca. */
@Injectable()
export class RewardsService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly clock: Clock,
    private readonly points: PointsService,
  ) {}

  async summary(userId: string) {
    return { ...(await this.points.summary(this.database.db, userId)), comoGanhar: POINTS, limiteDiario: 'Mais de 2 h de corrida por dia não dão pontos extra.' };
  }

  async history(userId: string) {
    return rows(this.database.db, sql`SELECT delta, reason AS motivo, created_at AS quando FROM points_ledger WHERE user_id = ${userId} ORDER BY created_at DESC LIMIT 50`);
  }

  /** Catálogo dos parceiros de corrida. */
  async catalog() {
    return rows(this.database.db, sql`
      SELECT id, partner AS parceiro, title AS titulo, scope AS ambito, cost AS pontos, stock AS restantes FROM reward_items
      WHERE active AND scope = 'parceiro' AND gym_id IS NULL
      ORDER BY cost`);
  }

  /**
   * Trocar pontos por um benefício: código válido 30 dias. Idempotente pela
   * chave da app; saldo e stock verificados na mesma transacção (RN-T64, RN-T65).
   */
  async redeem(userId: string, itemId: string, key: string) {
    return this.database.tx(async (tx) => {
      const prev = await one<{ code: string; expires_at: string; cost: number }>(tx, sql`SELECT code, expires_at, cost FROM redemptions WHERE user_id = ${userId} AND item_id = ${itemId} AND idempotency_key = ${key} AND EXISTS (SELECT 1 FROM reward_items i WHERE i.id = item_id AND i.scope = 'parceiro' AND i.gym_id IS NULL)`);
      if (prev) return { codigo: prev.code, validoAte: new Date(prev.expires_at).toISOString(), pontosGastos: prev.cost, repetido: true };
      const item = await one<{ cost: number; stock: number | null; active: boolean }>(tx, sql`SELECT cost, stock, active FROM reward_items WHERE id = ${itemId} AND scope = 'parceiro' AND gym_id IS NULL FOR UPDATE`);
      if (!item || !item.active) throw notFound('Recompensa');
      if (item.stock !== null && item.stock <= 0) throw new DomainError('ESGOTADO', 'Esta recompensa esgotou.', 409);
      // Bloqueia as trocas da pessoa para dois pedidos em simultâneo não gastarem o mesmo saldo.
      await tx.execute(sql`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`);
      const { pontos } = await this.points.summary(tx, userId);
      if (pontos < item.cost) throw new DomainError('PONTOS_INSUFICIENTES', `Faltam ${item.cost - pontos} pontos.`, 409, { faltam: item.cost - pontos });
      const id = uuidv7();
      const code = `R-${randomBytes(3).toString('hex').toUpperCase()}`;
      const expires = new Date(this.clock.now().getTime() + 30 * 86_400_000);
      await tx.execute(sql`INSERT INTO redemptions (id, user_id, item_id, code, cost, idempotency_key, expires_at) VALUES (${id}, ${userId}, ${itemId}, ${code}, ${item.cost}, ${key}, ${expires.toISOString()})`);
      if (item.stock !== null) await tx.execute(sql`UPDATE reward_items SET stock = stock - 1 WHERE id = ${itemId}`);
      await this.points.spend(tx, userId, item.cost, id);
      return { codigo: code, validoAte: expires.toISOString(), pontosGastos: item.cost, saldo: pontos - item.cost };
    });
  }
}
