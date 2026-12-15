import { STATUS_CODES } from 'node:http';
import type { ErrorRequestHandler, RequestHandler, Response } from 'express';

/** Sends an RFC 9457 problem+json response. */
export function sendProblem(res: Response, status: number, title: string, detail?: string) {
  res
    .status(status)
    .type('application/problem+json')
    .json({ type: 'about:blank', title, status, ...(detail ? { detail } : {}) });
}

export const notFound: RequestHandler = (req, res) => {
  sendProblem(res, 404, 'Not Found', `No route for ${req.method} ${req.originalUrl}`);
};

/** Central error handler: always answers, never leaks internals for 5xx. */
export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status >= 500) {
    console.error(
      JSON.stringify({
        level: 'error',
        msg: 'unhandled error',
        method: req.method,
        path: req.originalUrl,
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return sendProblem(res, 500, 'Internal Server Error');
  }
  // Client errors from Express/body-parser carry `expose: true` when the message is safe to show.
  return sendProblem(res, status, STATUS_CODES[status] ?? 'Bad Request', err.expose ? err.message : undefined);
};
