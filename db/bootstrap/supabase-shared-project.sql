-- One-time setup of the demo's schema inside LinqSync's Supabase project.
-- Run in the Supabase SQL editor (it runs as `postgres`). Replace both passwords first
-- with long random values; keep them only in .env, Vercel and GitHub secrets.
--
-- Isolation model: the demo owns one schema and two roles that hold no privileges
-- on anything else. Migrations and seeding run as ir_owner, never as postgres, so
-- even a buggy TRUNCATE in a demo script cannot reach LinqSync's tables.

begin;

create role ir_owner   login password 'REPLACE_WITH_OWNER_PASSWORD'   connection limit 3;
create role ir_runtime login password 'REPLACE_WITH_RUNTIME_PASSWORD' connection limit 10;

-- Lets postgres create the schema on ir_owner's behalf.
grant ir_owner to postgres;
create schema incident_review authorization ir_owner;
grant usage on schema incident_review to ir_runtime;

alter role ir_owner   set search_path = incident_review;
alter role ir_runtime set search_path = incident_review;
alter role ir_runtime set statement_timeout = '5s';
alter role ir_runtime set idle_in_transaction_session_timeout = '10s';

-- Supabase's API roles get nothing here. They have no grants by default; this makes it explicit.
revoke all on schema incident_review from anon, authenticated, service_role;

commit;

-- Read-only checks to run afterwards ------------------------------------------

-- 1) No API role can use the schema. Expect three rows with `false`.
select r as api_role, has_schema_privilege(r, 'incident_review', 'usage') as has_usage
from unnest(array['anon', 'authenticated', 'service_role']) as r;

-- 2) LinqSync SECURITY DEFINER functions in `public` that ir_runtime could call.
--    Every role can execute functions by default. Review each row; if one shouldn't be
--    callable by arbitrary roles: revoke execute on function <name> from public;
--    then grant it back only to the roles LinqSync needs.
select p.oid::regprocedure as function
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where p.prosecdef
  and n.nspname = 'public'
  and has_function_privilege('ir_runtime', p.oid, 'execute');

-- Also confirm in the dashboard: Settings > Data API > Exposed schemas must NOT list incident_review.
