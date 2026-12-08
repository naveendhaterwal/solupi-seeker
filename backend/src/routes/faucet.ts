import { Router } from 'express';
import { z } from 'zod';
import { getFaucetInfo, sendAirdrop } from '../services/faucet/faucet.js';
import { HttpError } from '../utils/errors.js';

const BASE58_REGEX = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const AirdropBodySchema = z.object({
  wallet: z.string().regex(BASE58_REGEX, 'Invalid base58 wallet address'),
  sol: z.number().min(0).default(0),
  usdc: z.number().min(0).default(0),
  tokens: z.boolean().default(false),
});

export const faucetRouter = Router();

/** GET /api/faucet: whether airdrops work here, the per-request limits and what the funder holds. */
faucetRouter.get('/', async (_req, res, next) => {
  try {
    res.json(await getFaucetInfo());
  } catch (err) {
    next(err);
  }
});

/** POST /api/faucet { wallet, sol, usdc, tokens }: sends devnet SOL, USDC and (tokens: true) the test tokens in one transaction. */
faucetRouter.post('/', async (req, res, next) => {
  try {
    const parsed = AirdropBodySchema.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, 'INVALID_REQUEST', 'Invalid airdrop request', parsed.error.issues);
    res.json(await sendAirdrop(parsed.data));
  } catch (err) {
    next(err);
  }
});
