import { Router } from 'express';
import { z } from 'zod';
import { address } from '@solana/kit';
import { hasSgt, skrName } from '../services/seeker/seekerService.js';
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
      res.json({ hasSgt: await hasSgt(owner) });
    } catch (err) {
      // An RPC failure is not a "no": the app shows no badge and says nothing.
      throw new HttpError(502, 'SGT_CHECK_FAILED', 'Could not check for a Seeker Genesis Token', err);
    }
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/seeker/profile?address=: { hasSgt, skrName }. Both reads run in parallel and fail
 * independently: a failed read is null ("unknown"), never a false "no", so the app shows nothing for it.
 * skrName is the wallet's primary Seeker ID, e.g. "alice.skr", or null when it hasn't picked one.
 */
seekerRouter.get('/profile', async (req, res, next) => {
  try {
    const parsed = QuerySchema.safeParse(req.query);
    if (!parsed.success) throw new HttpError(400, 'INVALID_REQUEST', 'Invalid wallet address');
    try {
      address(parsed.data.address);
    } catch {
      throw new HttpError(400, 'INVALID_REQUEST', 'Invalid wallet address');
    }
    const [sgt, name] = await Promise.allSettled([hasSgt(parsed.data.address), skrName(parsed.data.address)]);
    res.json({
      hasSgt: sgt.status === 'fulfilled' ? sgt.value : null,
      skrName: name.status === 'fulfilled' ? name.value : null,
    });
  } catch (err) {
    next(err);
  }
});
