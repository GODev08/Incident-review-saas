# incident-review-saas

Staff file incidents, a supervisor in the same tenant reviews them, and every change is recorded in an audit trail.
React + TypeScript, an Express API, PostgreSQL and Playwright.

**Status: M0 (deploy spike).** Nothing here counts as working until it links to a passing run.
Progress and evidence: [docs/M0-SPIKE.md](docs/M0-SPIKE.md).

## Layout

```
apps/web/          React 19 + Vite + React Router
apps/api/          Express 5 app (createApp) + local server
api/index.ts       Vercel Function entry: exports the Express app
packages/shared/   zod schemas shared by API and web
db/local-init/     local Postgres roles + schema (mirrors db/bootstrap)
db/bootstrap/      one-time setup inside the hosted Supabase project
scripts/           isolation check for the shared database
```

## Run locally

Requires Node 22 and PostgreSQL 17. With Docker:

```sh
cp .env.example .env
npm run db:up            # postgres:17 with the roles and schema from db/local-init
npm install
npm run dev              # API on :3001, web on :5173
npm run db:check-isolation
```

Without Docker, apply `db/local-init/01-roles-and-schema.sql` as a superuser to a database named `incident_review` on any PostgreSQL 17, and point the URLs in `.env` at it.
