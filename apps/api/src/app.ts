import express from 'express';
import { errorHandler, notFound } from './http/errors.js';
import { healthRouter } from './routes/health.js';

/** Builds the Express app without listening, so Vercel and tests can mount it. */
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // Vercel's proxy sits in front of the function; trust one hop so req.ip is the client.
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));

  app.use('/api', healthRouter);

  app.use('/api', notFound);
  app.use(errorHandler);
  return app;
}
