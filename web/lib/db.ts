import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { env } from './env';
import { logError } from './logger';

let pool: Pool | null = null;

function needsSsl(url: string): boolean {
  if (/sslmode=(require|verify-ca|verify-full)/.test(url)) return true;
  if (/sslmode=disable/.test(url)) return false;
  const host = (() => {
    try {
      return new URL(url).hostname;
    } catch {
      return '';
    }
  })();
  return host !== '' && host !== 'localhost' && host !== '127.0.0.1' && host !== '::1';
}

export function getPool(): Pool {
  if (pool) return pool;
  const connectionString = env.databaseUrl;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not configured');
  }
  pool = new Pool({
    connectionString,
    max: 4,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
    ssl: needsSsl(connectionString) ? { rejectUnauthorized: false } : undefined
  });
  pool.on('error', (err) => {
    logError('db_pool_error', { error: err.message });
  });
  return pool;
}

export async function query<T extends QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<T[]> {
  const result = await getPool().query<T>(text, params);
  return result.rows;
}

export async function queryOne<T extends QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* the original error is the one that matters */
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function pingDatabase(): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
  const started = Date.now();
  try {
    await query('SELECT 1 AS ok');
    return { ok: true, latencyMs: Date.now() - started };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: error instanceof Error ? error.message : 'unknown database error'
    };
  }
}

export async function closePool(): Promise<void> {
  if (pool) {
    const current = pool;
    pool = null;
    await current.end();
  }
}
