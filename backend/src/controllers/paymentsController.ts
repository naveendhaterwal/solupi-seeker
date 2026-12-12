import type { Request, Response } from 'express';
import { env } from '../config/env.js';
import { toEventDto, toPaymentDto } from '../services/payment/dto.js';
import * as orchestrator from '../services/payment/orchestrator.js';
import * as payments from '../services/payment/paymentService.js';
import { getPaymentProof } from '../services/payment/proofService.js';
import { recordEvent } from '../services/payment/paymentStateService.js';
import { log } from '../utils/logger.js';
import { clientEventBody, createPaymentBody, listPaymentsQuery, paymentIdParams, solanaSubmitBody } from './paymentSchemas.js';
import { background } from '../utils/background.js';

export async function create(req: Request, res: Response) {
  const body = createPaymentBody.parse(req.body);
  const payment = await payments.createPayment(body);
  res.status(201).json(toPaymentDto(payment));
}

/** History for one wallet. Amounts and merchants only; the wallet's transfers are public on-chain anyway. */
export async function list(req: Request, res: Response) {
  const { wallet } = listPaymentsQuery.parse(req.query);
  const paymentList = await payments.listPaymentsForWallet(wallet);
  const waitingMap = await payments.getWaitingForUpiMap(paymentList.map((p) => p.id));
  res.json(paymentList.map((p) => toPaymentDto(p, waitingMap.get(p.id) ?? null)));
}

export async function get(req: Request, res: Response) {
  const { id } = paymentIdParams.parse(req.params);
  const payment = await payments.getPayment(id);
  // Serverless hosts can freeze or restart between requests, so a poll also
  // restarts a stalled Solana check. monitorSolana is idempotent.
  if (payment.status === 'SOLANA_PENDING') background(orchestrator.monitorSolana(id), `poll monitorSolana ${id}`);
  const events = await payments.getEvents(id);
  const waitingEvent = events.find((e) => e.toStatus === 'WAITING_FOR_UPI');
  const waitingForUpiSince = waitingEvent ? waitingEvent.createdAt.toISOString() : null;
  res.json({ ...toPaymentDto(payment, waitingForUpiSince), events: events.map(toEventDto) });
}

export async function cancel(req: Request, res: Response) {
  const { id } = paymentIdParams.parse(req.params);
  const payment = await payments.cancelPayment(id);
  res.json(toPaymentDto(payment));
}

/** The app's signature is a claim, not proof: this only starts server-side verification. */
export async function solTx(req: Request, res: Response) {
  const { id } = paymentIdParams.parse(req.params);
  res.json({ txBase64: await payments.solPaymentTx(id) });
}

export async function submitSolana(req: Request, res: Response) {
  const { id } = paymentIdParams.parse(req.params);
  const { signature } = solanaSubmitBody.parse(req.body);
  const payment = await orchestrator.submitSolanaSignature(id, signature);
  const waitingForUpiSince = await payments.getWaitingForUpiSince(id);
  res.status(202).json(toPaymentDto(payment, waitingForUpiSince));
}

export async function event(req: Request, res: Response) {
  const { id } = paymentIdParams.parse(req.params);
  const { type, detail } = clientEventBody.parse(req.body);
  await payments.getPayment(id);
  await recordEvent(id, type, { note: detail ? `App: ${detail}` : 'Reported by app' });
  log.info('WALLET', `${id} ${type}`);
  res.status(204).end();
}

export async function retry(req: Request, res: Response) {
  const { id } = paymentIdParams.parse(req.params);
  const updated = await orchestrator.retry(id);
  const waitingForUpiSince = await payments.getWaitingForUpiSince(id);
  res.json(toPaymentDto(updated, waitingForUpiSince));
}

export async function demoConfirmUpi(req: Request, res: Response) {
  const { id } = paymentIdParams.parse(req.params);
  const customRef =
    typeof req.body?.upiReference === 'string' && req.body.upiReference.trim()
      ? req.body.upiReference.trim()
      : undefined;
  const updated = await orchestrator.demoConfirmUpi(id, customRef);
  const waitingForUpiSince = await payments.getWaitingForUpiSince(id);
  res.json(toPaymentDto(updated, waitingForUpiSince));
}

/**
 * Returns the operator's UPI payment screenshot.
 * Auth: the same as GET /api/payments/:id today (the payment ID is the capability).
 */
export async function getProof(req: Request, res: Response) {
  const { id } = paymentIdParams.parse(req.params);
  const proof = await getPaymentProof(id);
  res.setHeader('Content-Type', proof.contentType);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.send(proof.buffer);
}

/** Newest confirmed Solana signature, for the website's proof card. Public, cached 60 s at the edge. */
export async function latestProof(_req: Request, res: Response) {
  const proof = await payments.getLatestProof();
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  res.json({ proof, cluster: 'devnet' });
}
