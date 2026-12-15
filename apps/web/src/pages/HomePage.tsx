import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { healthResponseSchema, type HealthResponse } from '@irs/shared';

type State =
  | { kind: 'loading' }
  | { kind: 'ok'; health: HealthResponse }
  | { kind: 'error'; message: string };

export function HomePage() {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/health', { signal: controller.signal })
      .then(async (res) => {
        // If the /api rewrite is wrong, the SPA fallback answers with HTML; say so plainly.
        if (!res.headers.get('content-type')?.includes('json')) {
          throw new Error(`/api/health returned HTTP ${res.status} with non-JSON content`);
        }
        const parsed = healthResponseSchema.safeParse(await res.json());
        if (!parsed.success) throw new Error(`/api/health returned an unexpected shape (HTTP ${res.status})`);
        setState({ kind: 'ok', health: parsed.data });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setState({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
      });
    return () => controller.abort();
  }, []);

  return (
    <>
      <h1>Deploy spike (M0)</h1>
      <p>Checks that this deployment reaches the API, the database and the shared package.</p>

      <section className="card" aria-labelledby="health-heading">
        <h2 id="health-heading">API health</h2>
        {state.kind === 'loading' && <p>Checking…</p>}
        {state.kind === 'error' && (
          <p className="bad" role="alert">
            {state.message}
          </p>
        )}
        {state.kind === 'ok' && <HealthDetails health={state.health} />}
      </section>

      <section className="card" aria-labelledby="deeplink-heading">
        <h2 id="deeplink-heading">Deep link</h2>
        <p>
          Open <Link to="/incidents/demo-123">/incidents/demo-123</Link>, then reload the page. It should render
          again rather than return a 404.
        </p>
      </section>
    </>
  );
}

function HealthDetails({ health }: { health: HealthResponse }) {
  const { db } = health;
  const dbClass = db.status === 'ok' ? 'ok' : db.status === 'error' ? 'bad' : undefined;
  return (
    <dl>
      <dt>API</dt>
      <dd className={health.status === 'ok' ? 'ok' : 'bad'}>{health.status}</dd>
      <dt>Environment</dt>
      <dd>{health.environment}</dd>
      <dt>Commit</dt>
      <dd>{health.commit ?? '—'}</dd>
      <dt>Database</dt>
      <dd className={dbClass}>
        {db.status}
        {db.status === 'error' && ` (${db.code})`}
      </dd>
      {db.status === 'ok' && (
        <>
          <dt>Role</dt>
          <dd>{db.role}</dd>
          <dt>Schema</dt>
          <dd>{db.schema ?? '—'}</dd>
          <dt>Postgres</dt>
          <dd>{db.serverVersion}</dd>
          <dt>Query time</dt>
          <dd>{db.latencyMs} ms</dd>
        </>
      )}
    </dl>
  );
}
