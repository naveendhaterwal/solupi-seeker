import type { RequestHandler } from 'express';
import { log } from '../utils/logger.js';

/** One line per request: method, path, status, duration. No bodies (they hold contacts). */
export const requestLog: RequestHandler = (req, res, next) => {
  const start = performance.now();
  res.on('finish', () => {
    // Polling GETs are noisy; only log them when something went wrong.
    if (req.method === 'GET' && res.statusCode < 400) return;
    log.info('HTTP', `${req.method} ${req.originalUrl} ${res.statusCode} ${Math.round(performance.now() - start)}ms`);
  });
  next();
};
