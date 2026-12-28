import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import type { SQL } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { drizzle as drizzlePostgres } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { MIGRATIONS } from './migrations/index.js';

export type Db = PgDatabase<PgQueryResultHKT>;
/** Transacção do Drizzle (o mesmo tipo que `db.transaction` entrega). */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
/** Algo que executa SQL: a ligação ou uma transacção. */
export type Exec = Db | Tx;

/**
 * Executa uma consulta e devolve as linhas, igual em PGlite e em PostgreSQL.
 * As consultas usam sempre o `sql` do Drizzle: os valores vão como parâmetros, nunca colados no texto.
 */
export async function rows<T = Record<string, unknown>>(ex: Exec, query: SQL): Promise<T[]> {
  const r = (await ex.execute(query)) as unknown;
  return (Array.isArray(r) ? r : (r as { rows: T[] }).rows) as T[];
}
export async function one<T = Record<string, unknown>>(ex: Exec, query: SQL): Promise<T | undefined> {
  return (await rows<T>(ex, query))[0];
}

/**
 * Ligação à base de dados.
 *  - `memory://` e `pglite://caminho`: PostgreSQL embutido (PGlite), para testes e desenvolvimento.
 *  - `postgres://…`: PostgreSQL real (produção).
 */
export class Database {
  private constructor(
    readonly db: Db,
    private readonly execRaw: (text: string) => Promise<void>,
    private readonly rowsRaw: (text: string) => Promise<Record<string, unknown>[]>,
    private readonly closeRaw: () => Promise<void>,
  ) {}

  static async connect(url: string): Promise<Database> {
    if (url.startsWith('postgres://') || url.startsWith('postgresql://')) {
      const client = postgres(url, { max: 10, onnotice: () => {} });
      const db = drizzlePostgres({ client }) as unknown as Db;
      return new Database(db, async (t) => void (await client.unsafe(t)), async (t) => [...(await client.unsafe(t))] as Record<string, unknown>[], () => client.end());
    }
    let client: PGlite;
    if (url === 'memory://') client = new PGlite();
    else {
      const path = url.replace(/^pglite:\/\//, '');
      mkdirSync(dirname(path), { recursive: true });
      client = new PGlite(path);
    }
    await client.waitReady;
    const db = drizzlePglite({ client }) as unknown as Db;
    return new Database(db, async (t) => void (await client.exec(t)), async (t) => (await client.query<Record<string, unknown>>(t)).rows, () => client.close());
  }

  /** Aplica as migrações em falta, por ordem, cada uma numa transacção. */
  async migrate(): Promise<string[]> {
    await this.execRaw('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const done = new Set((await this.rowsRaw('SELECT name FROM schema_migrations')).map((r) => String(r.name)));
    const applied: string[] = [];
    for (const [name, text] of MIGRATIONS) {
      if (done.has(name)) continue;
      await this.execRaw(`BEGIN;\n${text}\nINSERT INTO schema_migrations(name) VALUES ('${name}');\nCOMMIT;`);
      applied.push(name);
    }
    return applied;
  }

  tx<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.db.transaction(fn);
  }

  async close() {
    await this.closeRaw();
  }
}

export const DATABASE = Symbol('DATABASE');
