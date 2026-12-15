import { z } from 'zod';

/** Contract for GET /api/health, validated by the API before sending and by the web app on receipt. */
export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  environment: z.string(),
  commit: z.string().nullable(),
  db: z.discriminatedUnion('status', [
    z.object({
      status: z.literal('ok'),
      role: z.string(),
      schema: z.string().nullable(),
      serverVersion: z.string(),
      latencyMs: z.number(),
    }),
    z.object({ status: z.literal('not_configured') }),
    z.object({ status: z.literal('error'), code: z.string() }),
  ]),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
