import { Router } from 'express';
import { sql } from 'drizzle-orm';
import { env } from '../config/env.js';
import { db } from '../db/client.js';

export const healthRouter = Router();

healthRouter.get('/', async (_req, res) => {
  let dbUp = true;
  try {
    await db.execute(sql`select 1`);
  } catch {
    dbUp = false;
  }
  res.status(dbUp ? 200 : 503).json({
    ok: dbUp,
    db: dbUp ? 'up' : 'down',
    network: env.SOLANA_NETWORK,
    usdcMint: env.USDC_MINT_ADDRESS,
    treasury: env.SOLANA_TREASURY_ADDRESS ?? null,
    messagingProvider: env.MESSAGING_PROVIDER,
    demoMode: env.DEMO_MODE,
  });
});
