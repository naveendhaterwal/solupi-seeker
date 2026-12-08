import { PublicKey } from '@solana/web3.js';
import { Router } from 'express';
import { z } from 'zod';
import {
  COINGECKO_ATTRIBUTION,
  getGuard,
  getInrPrice,
} from '../services/market/coingecko.js';
import { DEVNET_USDC_MINT, MAINNET_USDC_MINT, SOL_MINT, toMainnetMint } from '../services/swap/jupiter.js';
import { judge } from '../services/market/guardRules.js';
import { HttpError } from '../utils/errors.js';
import { TEST_TOKENS } from '../services/market/testTokens.js';

export const marketRouter = Router();

const TOKEN_DECIMALS: Record<string, number> = {
  [DEVNET_USDC_MINT]: 6,
  [MAINNET_USDC_MINT]: 6,
  USDC: 6,
  [SOL_MINT]: 9,
  SOL: 9,
  DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263: 5, // BONK
};

const BASE58_MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

function assertValidMint(mint: string): void {
  if (!BASE58_MINT.test(mint)) {
    throw new HttpError(400, 'INVALID_MINT', 'Invalid Solana mint address');
  }
  try {
    new PublicKey(mint);
  } catch {
    throw new HttpError(400, 'INVALID_MINT', 'Invalid Solana mint address');
  }
}

const QuoteQuerySchema = z.object({
  mint: z.string().trim().min(1),
  inr: z.coerce.number().finite().positive(),
  decimals: z.coerce.number().int().min(0).max(12).optional(),
});

const GuardQuerySchema = z.object({
  mint: z.string().trim().min(1),
  /** What the payment is worth in USD, for the liquidity rule. Optional: 0 skips that rule. */
  usd: z.coerce.number().finite().min(0).optional(),
});

export function roundUpTokenAmount(inr: number, inrPerToken: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.ceil((inr / inrPerToken) * factor) / factor;
}

/** GET /api/market/tokens: the devnet test tokens the app can pay with (public data only). */
marketRouter.get('/tokens', (_req, res) => {
  res.json({
    tokens: TEST_TOKENS.map(({ symbol, label, devnetMint, mainnetMint, decimals }) => ({ symbol, label, mint: devnetMint, mainnetMint, decimals })),
  });
});

marketRouter.get('/quote', async (req, res, next) => {
  try {
    const parsed = QuoteQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      const rawMint = typeof req.query.mint === 'string' ? req.query.mint.trim() : '';
      if (!rawMint) {
        throw new HttpError(400, 'INVALID_MINT', 'Missing or invalid Solana mint address');
      }
      throw new HttpError(400, 'INVALID_REQUEST', 'Missing or invalid mint/inr query parameters');
    }

    const { mint, inr } = parsed.data;
    assertValidMint(mint);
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
      throw new HttpError(400, 'INVALID_MINT', 'Missing or invalid Solana mint address');
    }

    assertValidMint(parsed.data.mint);
    const mainnetMint = toMainnetMint(parsed.data.mint);
    let guard: Awaited<ReturnType<typeof getGuard>> | null = null;
    // No CoinGecko data means "unknown" (amber, doesn't block), not an error. Allow-listed tokens stay green either way.
    try {
      guard = await getGuard(parsed.data.mint);
    } catch (err) {
      if (!(err instanceof HttpError) || err.status !== 502) throw err;
    }
    const verdict = judge(guard, parsed.data.usd ?? 0, mainnetMint);
    res.json({
      ...(guard ?? {}),
      level: verdict.level,
      reasons: verdict.reasons,
      attribution: COINGECKO_ATTRIBUTION,
    });
  } catch (err) {
    next(err);
  }
});
