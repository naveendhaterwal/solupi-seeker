import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requestLog } from './middleware/requestLog.js';
import { authRouter } from './routes/auth.js';
import { configRouter } from './routes/config.js';
import { faucetRouter } from './routes/faucet.js';
import { seekerRouter } from './routes/seeker.js';
import { healthRouter } from './routes/health.js';
import { legalRouter } from './routes/legal.js';
import { logsRouter } from './routes/logs.js';
import { marketRouter } from './routes/market.js';
import { paymentsRouter } from './routes/payments.js';
import { pricesRouter } from './routes/prices.js';
import { rpcRouter } from './routes/rpc.js';
import { swapRouter } from './routes/swap.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (env.CORS_ORIGINS === '*') return callback(null, true);
        const allowed = env.CORS_ORIGINS.split(',').map((o) => o.trim());
        if (allowed.includes(origin) || allowed.includes('*')) return callback(null, true);
        if (/^https?:\/\/(localhost|127\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(origin)) {
          return callback(null, true);
        }
        callback(new Error(`Not allowed by CORS: ${origin}`));
      },
    }),
  );
  app.use(requestLog);
  app.use(express.json({ limit: '16kb' }));

  app.get(['/solupi.apk', '/download'], (_req, res) => {
    res.download('/Users/n2/Desktop/SolUpi/builds/solupi-demo.apk', 'solupi.apk');
  });

  app.use('/', legalRouter);
  app.use('/health', healthRouter);
  app.use('/api/health', healthRouter);
  app.use('/api/config', configRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/payments', paymentsRouter);
  app.use('/api/logs', logsRouter);
  app.use('/api/market', marketRouter);
  app.use('/api/prices', pricesRouter);
  app.use('/api/swap', swapRouter);
  app.use('/api/faucet', faucetRouter);
  app.use('/api/seeker', seekerRouter);
  app.use('/api/rpc', rpcRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

/**
 * Vercel's Express detection uses this file as the serverless entry and needs a
 * default export. Locally, src/index.ts calls createApp() and listens instead.
 */
export default createApp();
