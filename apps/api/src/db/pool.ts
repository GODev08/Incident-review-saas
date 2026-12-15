import pg from 'pg';
import { attachDatabasePool } from '@vercel/functions';
import { buildClientConfig } from './config.js';

// Supabase's transaction pooler doesn't support prepared statements:
// never pass a query `name` to pool.query / client.query.

let pool: pg.Pool | null | undefined;

/** Module-scope pool, created on first use. Returns null when DATABASE_URL is unset. */
export function getPool(): pg.Pool | null {
  if (pool !== undefined) return pool;

  const url = process.env.DATABASE_URL;
  if (!url) return (pool = null);

  pool = new pg.Pool({
    ...buildClientConfig(url, process.env.DATABASE_CA_CERT),
    max: Number(process.env.DATABASE_POOL_MAX ?? 3),
    idleTimeoutMillis: 5_000,
    connectionTimeoutMillis: 5_000,
  });
  // The pooler can drop idle clients; without a listener that error crashes the process.
  pool.on('error', (err) => {
    console.error(JSON.stringify({ level: 'error', msg: 'idle pg client error', code: pgErrorCode(err) }));
  });
  // On Vercel, lets the function release idle clients before it is suspended.
  if (process.env.VERCEL) attachDatabasePool(pool);
  return pool;
}

export function pgErrorCode(err: unknown): string {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : 'unknown';
}
