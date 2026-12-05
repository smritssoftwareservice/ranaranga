import fs from "node:fs";
import path from "node:path";
import { Pool, type PoolClient } from "pg";
import { PGlite } from "@electric-sql/pglite";

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export interface DbClient {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
}

interface GlobalDbState {
  pool?: Pool;
  pglite?: PGlite;
  readyPromise?: Promise<void>;
  seedFn?: (db: DbClient) => Promise<void>;
}

const g = globalThis as unknown as { __quickestateDb?: GlobalDbState };
if (!g.__quickestateDb) {
  g.__quickestateDb = {};
}
const state = g.__quickestateDb;

function getDbUrl(): string {
  return process.env.DATABASE_URL?.trim() || "pglite://.local-pgdata";
}

function isPostgresUrl(url: string): boolean {
  return url.startsWith("postgres://") || url.startsWith("postgresql://");
}

function getPool(): Pool {
  if (!state.pool) {
    state.pool = new Pool({
      connectionString: getDbUrl(),
      max: 15,
      idleTimeoutMillis: 30000,
    });
  }
  return state.pool;
}

async function getPglite(): Promise<PGlite> {
  if (!state.pglite) {
    const url = getDbUrl();
    const target = url.replace(/^pglite:\/\//, "");
    if (target === "memory://" || target === ":memory:") {
      state.pglite = new PGlite();
    } else {
      const absDir = path.isAbsolute(target)
        ? target
        : path.resolve(/*turbopackIgnore: true*/ process.cwd(), target);
      fs.mkdirSync(absDir, { recursive: true });
      state.pglite = new PGlite(absDir);
    }
    await state.pglite.waitReady;
  }
  return state.pglite;
}

function wrapPgClient(client: Pool | PoolClient): DbClient {
  return {
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<QueryResult<T>> {
      const res = await client.query(sql, params);
      return {
        rows: res.rows as T[],
        rowCount: res.rowCount ?? res.rows.length,
      };
    },
    async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
      const res = await client.query(sql, params);
      return (res.rows[0] as T) ?? null;
    },
  };
}

function wrapPglite(pg: PGlite | { query: PGlite["query"] }): DbClient {
  return {
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<QueryResult<T>> {
      const res = await pg.query(sql, params);
      return {
        rows: res.rows as T[],
        rowCount: res.affectedRows ?? res.rows.length,
      };
    },
    async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
      const res = await pg.query(sql, params);
      return (res.rows[0] as T) ?? null;
    },
  };
}

export function registerSeedRunner(fn: (db: DbClient) => Promise<void>) {
  state.seedFn = fn;
}

export async function runMigrations(client?: DbClient): Promise<void> {
  const migrationPath = path.resolve(process.cwd(), "db", "migrations", "001_init.sql");
  const sql = fs.readFileSync(migrationPath, "utf8");
  const url = getDbUrl();

  if (isPostgresUrl(url)) {
    const target = client ?? wrapPgClient(getPool());
    await target.query(sql);
  } else if (client) {
    // Inside an existing PGlite client/tx, execute statements
    await client.query(sql);
  } else {
    const pg = await getPglite();
    await pg.exec(sql);
  }
}

export async function ensureDatabaseReady(): Promise<void> {
  if (!state.readyPromise) {
    state.readyPromise = (async () => {
      await runMigrations();
      if (process.env.AUTO_SEED_DEMO !== "false" && state.seedFn) {
        const db = await getRawDbClient();
        const existing = await db.queryOne<{ count: string }>("SELECT COUNT(*)::text AS count FROM cities");
        if (!existing || Number(existing.count) === 0) {
          await state.seedFn(db);
        }
      }
    })().catch((err) => {
      state.readyPromise = undefined;
      throw err;
    });
  }
  return state.readyPromise;
}

async function getRawDbClient(): Promise<DbClient> {
  const url = getDbUrl();
  if (isPostgresUrl(url)) {
    return wrapPgClient(getPool());
  }
  const pg = await getPglite();
  return wrapPglite(pg);
}

export async function query<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  await ensureDatabaseReady();
  const client = await getRawDbClient();
  return client.query<T>(sql, params);
}

export async function queryOne<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T | null> {
  await ensureDatabaseReady();
  const client = await getRawDbClient();
  return client.queryOne<T>(sql, params);
}

export async function withTransaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
  await ensureDatabaseReady();
  const url = getDbUrl();

  if (isPostgresUrl(url)) {
    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      const result = await fn(wrapPgClient(client));
      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  } else {
    const pg = await getPglite();
    return pg.transaction(async (tx) => {
      return fn(wrapPglite(tx));
    });
  }
}

export async function resetDbForTests(): Promise<void> {
  if (state.pglite) {
    await state.pglite.close();
    state.pglite = undefined;
  }
  if (state.pool) {
    await state.pool.end();
    state.pool = undefined;
  }
  state.readyPromise = undefined;
}

export function getDbEngineInfo() {
  const url = getDbUrl();
  return {
    engine: isPostgresUrl(url) ? "postgresql" : "pglite-embedded-postgresql",
    target: isPostgresUrl(url) ? "external-postgres" : url,
  };
}
