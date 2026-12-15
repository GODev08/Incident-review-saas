# M0: deploy spike

Timeboxed and non-blocking. If a hosted check is blocked, M1 continues locally and this page records what failed and why. A status changes only after the check has actually been run.

## What the spike consists of

- **Vercel function:** `api/index.ts` exports the Express app from `apps/api/src/app.ts`. `vercel.json` rewrites `/api/*` to that function and everything else to `index.html`.
- **`GET /api/health`:** runs `current_user`, `current_schema()` and `server_version` through the pool. The response is validated with the shared zod schema, so a broken `@irs/shared` import fails loudly.
- **Web app:** the start page shows that health result, parsed with the same shared schema. `/incidents/:id` is the deep-link test route.
- **`db/bootstrap/supabase-shared-project.sql`:** one-time setup of the demo's schema and roles inside LinqSync's Supabase project.
- **`npm run db:check-isolation`:** proves the demo roles can't read or create anything outside `incident_review`.

## Results

### Local: 2026-12-14

Windows 11, Node 22.23.2, PostgreSQL 17.12 from the `embedded-postgres` binaries (this machine has no Docker). The `db/local-init` SQL was applied directly. `docker compose` itself has **not** been run yet.

| Check | Result |
|---|---|
| Typecheck: shared, API, web, Vercel entry, scripts | Passed |
| Fresh `npm install` builds `@irs/shared` via `postinstall`; production web build | Passed |
| `/api/health` as `ir_runtime` returns `db.status: ok`, schema `incident_review`, PostgreSQL 17.12 | Passed |
| Wrong DB password returns 503; the body carries only SQLSTATE `28P01` (details go to logs) | Passed |
| Remote DB host without `DATABASE_CA_CERT` refuses to connect (`config`); there is no unverified-TLS fallback | Passed |
| Unknown `/api` route returns 404 problem+json; malformed JSON returns 400 problem+json | Passed |
| Isolation check: 11 PASS, 3 SKIP (Supabase API roles don't exist locally) | Passed |
| Isolation check exits 1 when `ir_runtime` is granted SELECT on the stand-in table (negative test) | Passed |
| Built web app in headless Edge: `/incidents/demo-123` renders on direct load; start page renders health via the shared schema | Passed |
| `npm run dev`: API and web resolve `@irs/shared` from source (verified with `dist` removed) | Passed |
| `vercel build` (CLI 69.1.0, TypeScript 7.0.2 native compiler) | Passed, with the Windows workaround below |
| Compiled function bundle, run with plain Node outside the repo: `/api/health` 200, `/api/nope` 404 | Passed |

Not provable locally:

- Vercel's rewrite at the edge (does `req.url` keep `/api/...`?)
- Supabase pooler TLS with the CA
- custom-role login through Supavisor
- `attachDatabasePool`
- the build on Vercel's Linux builders

### Hosted: not yet run

| Check | Status |
|---|---|
| Bootstrap SQL applied in LinqSync's project; its two read-only checks return the expected rows | Not yet run |
| `incident_review` is absent from Data API exposed schemas | Not yet run |
| `npm run db:check-isolation` against the hosted poolers, with a real LinqSync table as the probe | Not yet run |
| Vercel build succeeds on Vercel | Not yet run |
| `https://<deployment>/api/health` returns `db.status: ok`, role `ir_runtime`, schema `incident_review` | Not yet run |
| `https://<deployment>/incidents/demo-123` renders on direct load and after reload | Not yet run |

## Findings

- **`vercel build` on Windows across drives.** `@vercel/node` compiles TypeScript 7 by running the native `tsc` into a temp folder and matching the emitted source maps back to the sources.
  - When `%TEMP%` (here on `C:`) and the repo (here on `E:`) are on different drives, TypeScript 7 writes `file:///E:/...` URLs into the maps. The lookup misses and the build fails with `TypeScript did not emit an output for api/index.ts`.
  - **Fix:** set `TEMP` and `TMP` to a folder on the repo's drive before running `vercel build`.
  - Vercel's Linux builders use a single root, so this shouldn't happen there; the hosted build check will confirm it. If it does happen, pin `typescript@6.0.3`, whose JS compiler API `@vercel/node` has long supported.
- **Vite on Windows binds `localhost` to `[::1]` only.** Browsers handle that. For curl or other scripted checks, pass `--host 127.0.0.1`.

## Hosted steps

1. **Supabase (LinqSync's project) → SQL editor.**
   - Paste `db/bootstrap/supabase-shared-project.sql` and replace both passwords with long random values. Avoid `@ : / ? #`, or URL-encode them in the connection strings.
   - Run it.
   - Check the two result sets: three `false` rows, and a list of LinqSync `SECURITY DEFINER` functions to review (ideally empty).
2. **Settings → Data API:** confirm `incident_review` is not listed under exposed schemas.
3. **Database settings → SSL:** download the CA certificate.
4. **Local `.env`** (copy `.env.example`):
   - `DATABASE_URL`: transaction pooler, port 6543, user `ir_runtime.<project-ref>`
   - `MIGRATION_DATABASE_URL`: session pooler, port 5432, user `ir_owner.<project-ref>`
   - `DATABASE_CA_CERT`: the downloaded CA
   - `ISOLATION_PROBE_TABLE`: a real LinqSync table

   Then run `npm run db:check-isolation`.
5. **GitHub:** create the public repo `incident-review-saas`.
6. **Vercel:** Add New → Project → import the repo, with the repo root as the root directory. Build settings come from `vercel.json`.
   - Set env vars for Production and Preview: `DATABASE_URL` (the runtime URL from step 4), `DATABASE_CA_CERT`, `DATABASE_POOL_MAX=3`.
   - Deploy. During M0, preview deployments also read the demo schema; that's fine for a read-only spike.
7. **Open the deployment** (logged in to Vercel if it's a protected preview):
   - `/api/health`
   - `/incidents/demo-123`: load it, then reload.

   Record the results here, or the build log if it fails.
