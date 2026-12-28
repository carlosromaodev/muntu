import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { uuidv7 } from '../common/ids.js';
import type { Exec } from '../db/database.js';

/**
 * Mensagens a enviar (SMS, push). Gravadas na mesma transacção que o facto que
 * as origina e enviadas depois por um processo à parte, com repetição (RNF-T40).
 */
@Injectable()
export class OutboxService {
  async enqueue(ex: Exec, channel: 'sms' | 'push', target: string, template: string, payload: Record<string, unknown>, opts: { dedupeKey?: string; sendAfter?: Date } = {}) {
    await ex.execute(sql`
      INSERT INTO outbox (id, channel, target, template, payload, dedupe_key, send_after)
      VALUES (${uuidv7()}, ${channel}, ${target}, ${template}, ${JSON.stringify(payload)}::jsonb, ${opts.dedupeKey ?? null}, ${(opts.sendAfter ?? new Date()).toISOString()})
      ON CONFLICT (dedupe_key) DO NOTHING`);
  }
}
