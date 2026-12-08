import { Router } from 'express';
import { env } from '../config/env.js';
import { getLiveExchangeRate } from '../services/quote/quoteService.js';

export const configRouter = Router();

/** Public chain config the app needs before any payment exists. No secrets: the RPC URL is not included. */
configRouter.get('/', async (_req, res) => {
  const { rate } = await getLiveExchangeRate();
  res.json({
    network: env.SOLANA_NETWORK,
    usdcMint: env.USDC_MINT_ADDRESS,
    usdcDecimals: env.USDC_DECIMALS,
    usdcInrRate: rate,
    treasury: env.SOLANA_TREASURY_ADDRESS ?? null,
    demoMode: env.DEMO_MODE,
    upiSettlementMode: env.upiSettlementMode,
  });
});
