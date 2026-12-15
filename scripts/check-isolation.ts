/**
 * Isolation check for the demo schema inside a shared Postgres (LinqSync's Supabase project).
 *
 * Connects as each demo role and proves it cannot touch anything outside `incident_review`.
 * Exits 1 if any check fails. Rerun after every migration that adds tables.
 *
 *   npm run db:check-isolation
 *
 * Env: DATABASE_URL (runtime role), MIGRATION_DATABASE_URL (owner role),
 *      DATABASE_CA_CERT (hosted only), ISOLATION_PROBE_TABLE (a table belonging to the other app).
 */
import '../apps/api/src/load-env.js';
import pg from 'pg';
import { buildClientConfig } from '../apps/api/src/db/config.js';

const SCHEMA = 'incident_review';
const API_ROLES = ['anon', 'authenticated', 'service_role'];

type Outcome = 'PASS' | 'FAIL' | 'WARN' | 'SKIP';
const results: { outcome: Outcome; who: string; check: string; detail: string }[] = [];
const record = (outcome: Outcome, who: string, check: string, detail = '') =>
  results.push({ outcome, who, check, detail });

const sqlState = (err: unknown) => {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : 'unknown';
};

/** Runs `sql` and expects it to be refused with insufficient_privilege (42501). */
async function expectDenied(client: pg.Client, who: string, check: string, sql: string) {
  await client.query('begin');
  try {
    await client.query(sql);
    record('FAIL', who, check, 'statement succeeded (rolled back)');
  } catch (err) {
    const code = sqlState(err);
    if (code === '42501') record('PASS', who, check, 'denied (42501)');
    else if (code === '42P01') record('FAIL', who, check, 'probe table not found; set ISOLATION_PROBE_TABLE to a real table of the other app');
    else record('FAIL', who, check, `unexpected error ${code}: ${(err as Error).message}`);
  } finally {
    await client.query('rollback');
  }
}

async function checkRole(who: 'runtime' | 'owner', url: string | undefined, probeTable: string) {
  const expectedRole = who === 'runtime' ? 'ir_runtime' : 'ir_owner';
  if (!url) {
    record('FAIL', who, 'connect', `${who === 'runtime' ? 'DATABASE_URL' : 'MIGRATION_DATABASE_URL'} is not set`);
    return null;
  }
  const client = new pg.Client(buildClientConfig(url, process.env.DATABASE_CA_CERT));
  try {
    await client.connect();
  } catch (err) {
    record('FAIL', who, 'connect', `${sqlState(err)}: ${(err as Error).message}`);
    return null;
  }

  const { rows } = await client.query<{ role_name: string; schema_name: string | null }>(
    'select current_user as role_name, current_schema() as schema_name',
  );
  const id = rows[0];
  record(id?.role_name === expectedRole ? 'PASS' : 'FAIL', who, 'connects as its own role', `current_user = ${id?.role_name}`);
  record(id?.schema_name === SCHEMA ? 'PASS' : 'FAIL', who, `search_path starts at ${SCHEMA}`, `current_schema() = ${id?.schema_name}`);

  const probe = probeTable.split('.').map((part) => client.escapeIdentifier(part)).join('.');
  await expectDenied(client, who, `cannot read ${probeTable}`, `select 1 from ${probe} limit 1`);
  await expectDenied(client, who, 'cannot create objects in public', 'create table public.ir_isolation_probe (id int)');
  if (who === 'runtime') {
    await expectDenied(client, who, `cannot create objects in ${SCHEMA}`, `create table ${SCHEMA}.ir_isolation_probe (id int)`);
  }
  return client;
}

async function checkExposure(client: pg.Client) {
  for (const role of API_ROLES) {
    try {
      const { rows } = await client.query<{ ok: boolean }>('select has_schema_privilege($1, $2, $3) as ok', [role, SCHEMA, 'usage']);
      record(rows[0]?.ok ? 'FAIL' : 'PASS', 'schema', `${role} has no usage on ${SCHEMA}`, rows[0]?.ok ? 'has usage' : '');
    } catch (err) {
      if (sqlState(err) === '42704') record('SKIP', 'schema', `${role} has no usage on ${SCHEMA}`, 'role does not exist here (not Supabase)');
      else throw err;
    }
  }

  const { rows: leaked } = await client.query<{ object: string; grantee: string }>(
    `select c.relname as object,
            case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as grantee
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
      cross join lateral aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
      where n.nspname = $1
        and (a.grantee = 0 or a.grantee::regrole::text = any($2))`,
    [SCHEMA, API_ROLES],
  );
  record(
    leaked.length === 0 ? 'PASS' : 'FAIL',
    'schema',
    `no ${SCHEMA} table is granted to PUBLIC or API roles`,
    leaked.map((l) => `${l.object} -> ${l.grantee}`).join(', '),
  );

  const { rows: definers } = await client.query<{ fn: string }>(
    `select p.oid::regprocedure::text as fn
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
      where p.prosecdef and n.nspname = 'public'
        and has_function_privilege('ir_runtime', p.oid, 'execute')`,
  );
  record(
    definers.length === 0 ? 'PASS' : 'WARN',
    'schema',
    'no SECURITY DEFINER function in public is callable by ir_runtime',
    definers.map((d) => d.fn).join(', '),
  );
}

async function main() {
  const probeTable = process.env.ISOLATION_PROBE_TABLE;
  if (!probeTable) {
    console.error('Set ISOLATION_PROBE_TABLE to a table that belongs to the other app (e.g. public.profiles).');
    process.exit(1);
  }

  const runtime = await checkRole('runtime', process.env.DATABASE_URL, probeTable);
  const owner = await checkRole('owner', process.env.MIGRATION_DATABASE_URL, probeTable);
  if (owner) await checkExposure(owner);
  await Promise.all([runtime?.end(), owner?.end()]);

  for (const r of results) {
    console.log(`${r.outcome.padEnd(4)}  ${r.who.padEnd(7)}  ${r.check}${r.detail ? `  [${r.detail}]` : ''}`);
  }
  const failed = results.filter((r) => r.outcome === 'FAIL').length;
  console.log(failed ? `\n${failed} check(s) failed.` : '\nAll isolation checks passed.');
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
