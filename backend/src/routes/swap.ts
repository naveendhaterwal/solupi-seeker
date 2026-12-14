import { Router } from 'express';
import { z } from 'zod';
import { isDeskEnabled, buildSwapTx } from '../services/swap/desk.js';
import { HttpError } from '../utils/errors.js';
import { swapHistory } from '../services/swap/history.js';

const BASE58_REGEX = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const SwapQuoteBodySchema = z.object({
  wallet: z.string().regex(BASE58_REGEX, 'Invalid base58 wallet address'),
  inputMint: z.string().regex(BASE58_REGEX, 'Invalid base58 input mint'),
  outputMint: z.string().regex(BASE58_REGEX, 'Invalid base58 output mint'),
  amount: z.string().regex(/^[1-9]\d*$/, 'Amount must be a positive integer in base units'),
});

export const swapRouter = Router();

swapRouter.use((_req, _res, next) => {
  if (!isDeskEnabled()) {
    return next(new HttpError(503, 'SWAP_UNAVAILABLE', 'Devnet swap desk is not available'));
  }
  next();
});

swapRouter.post('/quote', async (req, res, next) => {
  try {
    const parsed = SwapQuoteBodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, 'INVALID_REQUEST', 'Invalid swap quote request', parsed.error.issues);
    }

    const { wallet, inputMint, outputMint, amount } = parsed.data;
    const result = await buildSwapTx({
      wallet,
      inMint: inputMint,
      outMint: outputMint,
      inAmount: amount,
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

/** GET /api/swap/history?wallet= — this wallet's desk swaps, read from Solana. */
swapRouter.get('/history', async (req, res, next) => {
  try {
    const wallet = String(req.query.wallet ?? '');
    if (!BASE58_REGEX.test(wallet)) {
      throw new HttpError(400, 'INVALID_REQUEST', 'Invalid base58 wallet address');
    }
    res.set('Cache-Control', 'no-store');
    res.json({ swaps: await swapHistory(wallet) });
  } catch (err) {
    next(err);
  }
});
