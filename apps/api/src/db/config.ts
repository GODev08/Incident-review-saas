import type { ClientConfig } from 'pg';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Turns a connection URL (+ optional CA) into pg client config.
 *
 * - Strips ?sslmode=: pg lets it override the `ssl` object, which would silently
 *   drop certificate verification.
 * - Non-local hosts require a CA and get verified TLS; there is no unverified fallback.
 */
export function buildClientConfig(url: string, caCert?: string): ClientConfig {
  const parsed = new URL(url);
  parsed.searchParams.delete('sslmode');
  const connectionString = parsed.toString();

  const ca = caCert?.replace(/\\n/g, '\n').trim();
  if (ca) return { connectionString, ssl: { ca, rejectUnauthorized: true } };
  if (LOCAL_HOSTS.has(parsed.hostname)) return { connectionString };
  throw new Error(`DATABASE_CA_CERT is required for non-local database host ${parsed.hostname}`);
}
