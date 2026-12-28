import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { uuidv7 } from '../common/ids.js';
import { DATABASE, rows, type Database } from '../db/database.js';

export type TimerIn = { nome: string; tipo: 'livre'; trabalhoS: number; descansoS: number; rondas: number };

// Mantém o formato dos intervalos de corrida já guardados. Os outros temporizadores ficam intactos.
const intervals = sql`kind = 'livre' AND cardinality(exercises) = 0`;

@Injectable()
export class TrainingService {
  constructor(@Inject(DATABASE) private readonly database: Database) {}

  async timers(userId: string) {
    return rows(this.database.db, sql`
      SELECT id, name AS nome, kind AS tipo, work_s AS "trabalhoS", rest_s AS "descansoS", rounds AS rondas
      FROM timers WHERE user_id = ${userId} AND ${intervals} ORDER BY created_at`);
  }

  async createTimer(userId: string, t: TimerIn) {
    const id = uuidv7();
    await this.database.db.execute(sql`
      INSERT INTO timers (id, user_id, name, kind, work_s, rest_s, rounds)
      VALUES (${id}, ${userId}, ${t.nome}, 'livre', ${t.trabalhoS}, ${t.descansoS}, ${t.rondas})`);
    return { id, ...t };
  }

  async deleteTimer(userId: string, id: string) {
    await this.database.db.execute(sql`DELETE FROM timers WHERE id = ${id} AND user_id = ${userId} AND ${intervals}`);
    return { ok: true };
  }
}
