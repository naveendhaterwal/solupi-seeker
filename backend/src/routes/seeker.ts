import { Router } from 'express';
import { z } from 'zod';
import { address, createSolanaRpc } from '@solana/kit';
import { hasSeekerGenesisToken } from '@solana-mobile/skr-genesis-token';
import { env } from '../config/env.js';
import { HttpError } from '../utils/errors.js';

/**
 * Seeker Genesis Token check, the way docs.solanamobile.com/solana-mobile-stack/seeker-genesis-token says:
 * the official @solana-mobile/skr-genesis-token package verifies each Token-2022 token's on-chain group
 * membership (group GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te). SGTs live on mainnet, so this reads
 * mainnet (read-only) even though payments run on devnet. No cache: one RPC read per call, and a stale
 * "yes" or "no" isn't worth the extra state.
 */
const QuerySchema = z.object({ address: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/) });

export const seekerRouter = Router();

/** GET /api/seeker/sgt?address=: { hasSgt }. Only a badge depends on it, so it never blocks a payment. */
seekerRouter.get('/sgt', async (req, res, next) => {
  try {
    const parsed = QuerySchema.safeParse(req.query);
    if (!parsed.success) throw new HttpError(400, 'INVALID_REQUEST', 'Invalid wallet address');
    let owner;
    try {
      owner = address(parsed.data.address);
    } catch {
      throw new HttpError(400, 'INVALID_REQUEST', 'Invalid wallet address');
    }
    try {
      const hasSgt = await hasSeekerGenesisToken(createSolanaRpc(env.MAINNET_RPC_URL), owner);
      res.json({ hasSgt });
    } catch (err) {
      // An RPC failure is not a "no": the app shows no badge and says nothing.
      throw new HttpError(502, 'SGT_CHECK_FAILED', 'Could not check for a Seeker Genesis Token', err);
    }
  } catch (err) {
    next(err);
  }
});
