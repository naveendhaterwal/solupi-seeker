import { Router } from 'express';
import { z } from 'zod';
import { solanaAddress } from '../controllers/paymentSchemas.js';
import { openSession } from '../services/auth/authService.js';

export const authRouter = Router();

const body = z.object({ walletAddress: solanaAddress });

/** POST /api/auth/session — Authorization: Bearer <Privy identity token | demo:deviceId> */
authRouter.post('/session', async (req, res) => {
  const { walletAddress } = body.parse(req.body);
  const bearer = req.header('authorization')?.replace(/^Bearer\s+/i, '');
  const { user, demo } = await openSession(bearer, walletAddress);
  res.json({ userId: user.id, walletAddress: user.walletAddress, provider: user.authProvider, demo });
});
