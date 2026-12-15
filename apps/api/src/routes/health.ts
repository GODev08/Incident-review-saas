import { Router } from 'express';
import { healthResponseSchema, type HealthResponse } from '@irs/shared';
import { getPool, pgErrorCode } from '../db/pool.js';

export const healthRouter = Router();

healthRouter.get('/health', async (_req, res) => {
  const db = await checkDatabase();
  // Validating with the shared schema also proves @irs/shared loads at runtime on Vercel.
  const body = healthResponseSchema.parse({
    status: db.status === 'error' ? 'degraded' : 'ok',
    environment: process.env.VERCEL_ENV ?? 'local',
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
    db,
  } satisfies HealthResponse);

  res
    .status(db.status === 'error' ? 503 : 200)
    .set('Cache-Control', 'no-store')
    .json(body);
});

async function checkDatabase(): Promise<HealthResponse['db']> {
  let pool;
  try {
    pool = getPool();
  } catch (err) {
    console.error(JSON.stringify({ level: 'error', msg: 'database config error', error: String(err) }));
    return { status: 'error', code: 'config' };
  }
  if (!pool) return { status: 'not_configured' };

  const started = performance.now();
  try {
    const { rows } = await pool.query<{ role_name: string; schema_name: string | null; server_version: string }>(
      `select current_user as role_name,
              current_schema() as schema_name,
              current_setting('server_version') as server_version`,
    );
    const row = rows[0];
    if (!row) return { status: 'error', code: 'no_rows' };
    return {
      status: 'ok',
      role: row.role_name,
      schema: row.schema_name,
      serverVersion: row.server_version,
      latencyMs: Math.round(performance.now() - started),
    };
  } catch (err) {
    // Full detail goes to logs only; the public response carries just the SQLSTATE / errno code.
    console.error(JSON.stringify({ level: 'error', msg: 'health query failed', code: pgErrorCode(err), error: String(err) }));
    return { status: 'error', code: pgErrorCode(err) };
  }
}
