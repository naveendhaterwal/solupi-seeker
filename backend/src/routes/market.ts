import { Router } from 'express';
import { z } from 'zod';
import {
  COINGECKO_ATTRIBUTION,
  getGuard,
  getInrPrice,
} from '../services/market/coingecko.js';
import { DEVNET_USDC_MINT, MAINNET_USDC_MINT, SOL_MINT } from '../services/swap/jupiter.js';
import { HttpError } from '../utils/errors.js';

export const marketRouter = Router();

const TOKEN_DECIMALS: Record<string, number> = {
  [DEVNET_USDC_MINT]: 6,
  [MAINNET_USDC_MINT]: 6,
  USDC: 6,
  [SOL_MINT]: 9,
  SOL: 9,
  DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263: 5, // BONK
};

const QuoteQuerySchema = z.object({
  mint: z.string().trim().min(1),
  inr: z.coerce.number().finite().positive(),
  decimals: z.coerce.number().int().min(0).max(12).optional(),
});

const GuardQuerySchema = z.object({
  mint: z.string().trim().min(1),
});

export function roundUpTokenAmount(inr: number, inrPerToken: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.ceil((inr / inrPerToken) * factor) / factor;
}

marketRouter.get('/quote', async (req, res, next) => {
  try {
    const parsed = QuoteQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new HttpError(400, 'INVALID_REQUEST', 'Missing or invalid mint/inr query parameters');
    }

    const { mint, inr } = parsed.data;
    const decimals = parsed.data.decimals ?? TOKEN_DECIMALS[mint] ?? 6;
    const price = await getInrPrice(mint);
    const tokenAmount = roundUpTokenAmount(inr, price.inrPerToken, decimals);

    res.json({
      mint,
      inrPerToken: price.inrPerToken,
      usdPerToken: price.usdPerToken,
      tokenAmount,
      source: price.source,
      lastUpdatedAt: price.lastUpdatedAt,
      attribution: COINGECKO_ATTRIBUTION,
    });
  } catch (err) {
    next(err);
  }
});

marketRouter.get('/guard', async (req, res, next) => {
  try {
    const parsed = GuardQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new HttpError(400, 'INVALID_REQUEST', 'Missing or invalid mint query parameter');
    }

    const guard = await getGuard(parsed.data.mint);
    res.json({
      ...guard,
      attribution: COINGECKO_ATTRIBUTION,
    });
  } catch (err) {
    next(err);
  }
});
