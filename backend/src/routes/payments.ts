import { Router } from 'express';
import { env } from '../config/env.js';
import * as c from '../controllers/paymentsController.js';

export const paymentsRouter = Router();

paymentsRouter.post('/', c.create);
paymentsRouter.get('/', c.list);
// Before '/:id', or Express would read "latest-proof" as a payment ID.
paymentsRouter.get('/latest-proof', c.latestProof);
paymentsRouter.get('/:id', c.get);
paymentsRouter.get('/:id/proof', c.getProof);
paymentsRouter.post('/:id/cancel', c.cancel);
paymentsRouter.post('/:id/sol-tx', c.solTx);
paymentsRouter.post('/:id/solana', c.submitSolana);
paymentsRouter.post('/:id/events', c.event);
paymentsRouter.post('/:id/retry', c.retry);
// Simulated UPI approval. In operator mode or non-demo mode, returns 404.
paymentsRouter.post('/:id/demo/confirm-upi', (req, res, next) => {
  if (!env.DEMO_MODE || env.upiSettlementMode === 'operator') {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not available' } });
  }
  return c.demoConfirmUpi(req, res).catch(next);
});
