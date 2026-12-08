import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError, z } from 'zod';
import { HttpError } from '../utils/errors.js';
import { log } from '../utils/logger.js';

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: `No route for ${req.method} ${req.path}` } });
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({ error: { code: 'VALIDATION_FAILED', message: 'Invalid request', details: z.flattenError(err).fieldErrors } });
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
    return;
  }
  // body-parser: malformed JSON or oversized body
  if (err?.type === 'entity.parse.failed' || err?.type === 'entity.too.large') {
    res.status(err.status ?? 400).json({ error: { code: 'BAD_BODY', message: err.message } });
    return;
  }
  log.error('HTTP', `Unhandled error on ${req.method} ${req.path}`, { message: err?.message });
  if (err?.stack) console.error(err.stack);
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Something went wrong' } });
};
