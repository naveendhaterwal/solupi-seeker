import { and, eq, inArray, ne } from 'drizzle-orm';
import { env } from '../../config/env.js';
import { db } from '../../db/client.js';
import { payments, users, type Payment } from '../../db/schema.js';
import { HttpError } from '../../utils/errors.js';
import { background } from '../../utils/background.js';
import { log } from '../../utils/logger.js';
import { messaging } from '../messaging/providers.js';
import { expectedTransfer, solana } from '../solana/solanaService.js';
import { generatePaymentLink } from '../upi/upiService.js';
import { getPayment } from './paymentService.js';
import { recordEvent, transition } from './paymentStateService.js';

/**
 * Drives a payment forward after the app hands over a Solana signature.
 * Each step asks a service for a result, then asks PaymentStateService to move.
 *
 *   SOLANA_PENDING → SOLANA_CONFIRMED → UPI_LINK_CREATED → MESSAGE_SENT → WAITING_FOR_UPI
 */

/** Payments with a verification loop running in this process. */
const monitoring = new Set<string>();

function isUniqueViolation(err: unknown) {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === '23505' || e?.cause?.code === '23505';
}

async function senderWallet(p: Payment) {
  const [u] = await db.select({ walletAddress: users.walletAddress }).from(users).where(eq(users.id, p.userId));
  return u!.walletAddress;
}

/** POST /:id/solana. Idempotent: the same signature twice returns the same payment. */
export async function submitSolanaSignature(id: string, signature: string): Promise<Payment> {
  const p = await getPayment(id);
  if (p.solanaTxSignature === signature) {
    if (p.status === 'SOLANA_PENDING') background(monitorSolana(id), `monitorSolana ${id}`);
    return p;
  }
  if (p.status !== 'CREATED') {
    throw new HttpError(409, 'ALREADY_SUBMITTED', `Payment is ${p.status}; a different transaction was already submitted`);
  }
  if (!env.SOLANA_TREASURY_ADDRESS) throw new HttpError(503, 'NOT_CONFIGURED', 'SOLANA_TREASURY_ADDRESS is not configured');

  log.info('SOLANA', `Signature received for ${id}`, { signature });
  await recordEvent(id, 'SOLANA_SIGNATURE_RECEIVED', { data: { signature } });

  let pending: Payment;
  try {
    pending = await transition(id, 'SOLANA_PENDING', {
      patch: { solanaTxSignature: signature },
      event: 'SOLANA_TRANSACTION_VERIFICATION_STARTED',
      note: 'Verifying USDC transfer on Solana',
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new HttpError(409, 'SIGNATURE_ALREADY_USED', 'This transaction was already used for another payment');
    // Lost a race with an identical submit: answer like the winner did.
    const now = await getPayment(id);
    if (now.solanaTxSignature === signature) return now;
    throw err;
  }
  background(monitorSolana(id), `monitorSolana ${id}`);
  return pending;
}

/** Waits for the transaction, verifies it, and records the verdict. Safe to call repeatedly. */
export async function monitorSolana(id: string): Promise<void> {
  if (monitoring.has(id)) return;
  monitoring.add(id);
  try {
    const p = await getPayment(id);
    if (p.status !== 'SOLANA_PENDING' || !p.solanaTxSignature) return;

    log.info('SOLANA', `Confirming transaction for ${id}`);
    const result = await solana.waitForConfirmation(expectedTransfer(p, p.solanaTxSignature, await senderWallet(p)));

    if (result.kind === 'confirmed') {
      await recordEvent(id, 'SOLANA_TRANSACTION_DETECTED', { data: { slot: result.slot } });
      await transition(id, 'SOLANA_CONFIRMED', {
        event: 'SOLANA_TRANSACTION_CONFIRMED',
        note: 'USDC transfer verified on-chain',
        data: { slot: result.slot, blockTime: result.blockTime },
      });
      log.info('SOLANA', `Transaction confirmed for ${id}`, { slot: result.slot });
      await continueAfterSolana(id);
    } else if (result.kind === 'rejected') {
      await recordEvent(id, 'SOLANA_TRANSACTION_DETECTED');
      log.warn('SOLANA', `Verification failed for ${id}: ${result.result.code}`);
      await transition(id, 'SOLANA_FAILED', {
        patch: { failureReason: result.result.reason },
        note: result.result.code,
        data: { code: result.result.code },
      });
    } else {
      log.warn('SOLANA', `Transaction for ${id} not confirmed in time`);
      await transition(id, 'SOLANA_FAILED', {
        patch: { failureReason: `Transaction was not confirmed within ${env.SOLANA_CONFIRM_TIMEOUT_SECONDS}s` },
        note: 'TIMEOUT',
      });
    }
  } catch (err) {
    log.error('SOLANA', `Monitor crashed for ${id}`, { message: (err as Error).message });
  } finally {
    monitoring.delete(id);
  }
}

/**
 * Everything after USDC is confirmed. Resumable: it starts from whatever step
 * the payment is on, so it also serves as "retry" for UPI_LINK_FAILED / MESSAGE_FAILED.
 */
export async function continueAfterSolana(id: string): Promise<Payment> {
  let p = await getPayment(id);

  if (p.status === 'SOLANA_CONFIRMED' || p.status === 'UPI_LINK_FAILED') {
    log.info('UPI', `Generating payment URI for ${id}`);
    try {
      const payeeVpa = env.UPI_SETTLEMENT_VPA || p.merchantUpi;
      const payeeName = env.UPI_SETTLEMENT_NAME || p.merchantName;
      const upiUri = generatePaymentLink({
        payeeVpa,
        payeeName,
        amountInr: Number(p.inrAmount),
        reference: p.id,
      });
      p = await transition(id, 'UPI_LINK_CREATED', { patch: { upiUri, failureReason: null }, note: 'UPI payment link generated' });
      log.info('UPI', `Payment URI created for ${id} (payee: ${payeeVpa})`);
    } catch (err) {
      return transition(id, 'UPI_LINK_FAILED', { patch: { failureReason: (err as Error).message } });
    }
  }

  if (p.status === 'UPI_LINK_CREATED' || p.status === 'MESSAGE_FAILED') {
    log.info('MESSAGE', `Sending payment request for ${id} via ${messaging.name}`);
    try {
      const sent = await messaging.sendPaymentRequest({
        payerContact: p.payerContact ?? (env.DEMO_MODE ? (env.DEMO_PAYER_CONTACT ?? null) : null),
        merchantName: p.merchantName,
        merchantUpi: p.merchantUpi,
        amountInr: Number(p.inrAmount),
        upiLink: p.upiUri!,
        paymentId: p.id,
      });
      p = await transition(id, 'MESSAGE_SENT', {
        patch: { messageStatus: sent.status, failureReason: null },
        note: sent.status === 'SIMULATED' ? 'DEMO: message simulated, not delivered' : `Delivered via ${messaging.name}`,
        data: { provider: messaging.name, providerMessageId: sent.providerMessageId },
      });
      log.info('MESSAGE', sent.status === 'SIMULATED' ? `Message simulated (DEMO) for ${id}` : `Message sent for ${id}`);
    } catch (err) {
      log.warn('MESSAGE', `Delivery failed for ${id}`, { message: (err as Error).message });
      return transition(id, 'MESSAGE_FAILED', { patch: { failureReason: (err as Error).message } });
    }
  }

  if (p.status === 'MESSAGE_SENT') {
    p = await transition(id, 'WAITING_FOR_UPI', {
      patch: { expiresAt: new Date(Date.now() + env.UPI_TTL_SECONDS * 1000) },
      note: 'Waiting for the payer to approve in their UPI app',
    });
    log.info('UPI', `Waiting for payer on ${id}`);
  }
  return p;
}

/** POST /:id/retry: only the steps that failed after USDC already arrived. */
export async function retry(id: string): Promise<Payment> {
  const p = await getPayment(id);
  if (p.status !== 'UPI_LINK_FAILED' && p.status !== 'MESSAGE_FAILED') {
    throw new HttpError(409, 'NOT_RETRYABLE', `Payment is ${p.status}; nothing to retry`);
  }
  return continueAfterSolana(id);
}

/**
 * DEMO_MODE only. Stands in for a UPI provider's payment callback, and says so
 * in the record: confirmation source "demo", reference prefixed DEMO.
 */
export async function demoConfirmUpi(id: string, customReference?: string): Promise<Payment> {
  if (!env.DEMO_MODE || env.upiSettlementMode === 'operator') throw new HttpError(404, 'NOT_FOUND', 'Not available');
  await getPayment(id); // 404 + lazy expiry
  const ref = customReference?.trim() || `DEMO${Date.now().toString().slice(-8)}`;
  await transition(id, 'UPI_CONFIRMED', {
    patch: { upiReference: ref, upiConfirmationSource: 'demo' },
    note: customReference ? `UPI transaction ID entered: ${ref}` : 'DEMO: simulated UPI approval. Not a bank confirmation.',
    data: { simulated: true, customReference: !!customReference },
  });
  log.info('UPI', `Payment confirmed for ${id} with ref ${ref}`);
  const done = await transition(id, 'COMPLETED', { note: 'Payment completed' });
  log.info('PAYMENT', `Completed ${id}`);
  return done;
}

export type OperatorConfirmInput = {
  utr: string;
  proofFileId?: string;
  approverChatId?: string | number;
  ocrAmountMatched?: boolean;
};

/**
 * Human operator confirms payment with 12-digit UTR and payment screenshot.
 * Works in any mode, requires status WAITING_FOR_UPI.
 */
export async function operatorConfirmUpi(
  id: string,
  input: OperatorConfirmInput,
  deps?: {
    getPayment?: typeof getPayment;
    db?: typeof db;
    transition?: typeof transition;
  },
): Promise<Payment> {
  const getPaymentFn = deps?.getPayment ?? getPayment;
  const dbClient = deps?.db ?? db;
  const transitionFn = deps?.transition ?? transition;

  const p = await getPaymentFn(id); // 404 + lazy expiry

  const utr = input?.utr ? String(input.utr).trim() : '';

  // Idempotency: if already confirmed/completed with this UTR
  if (p.status === 'COMPLETED' || p.status === 'UPI_CONFIRMED') {
    if (p.upiReference === utr) {
      return p;
    }
    throw new HttpError(409, 'ALREADY_APPROVED', 'Payment already approved');
  }

  if (p.status !== 'WAITING_FOR_UPI') {
    throw new HttpError(409, 'INVALID_STATUS', `Payment is ${p.status}; must be WAITING_FOR_UPI`);
  }

  // UTR must be 12 digits
  if (!utr || !/^\d{12}$/.test(utr)) {
    throw new HttpError(400, 'INVALID_UTR', 'UTR must be a 12-digit number');
  }

  // Pre-check for duplicate UTR for friendly error
  const [existing] = await dbClient
    .select({ id: payments.id })
    .from(payments)
    .where(and(eq(payments.upiReference, utr), ne(payments.id, id)));
  if (existing) {
    throw new HttpError(409, 'UTR_ALREADY_USED', 'UTR already used');
  }

  try {
    await transitionFn(id, 'UPI_CONFIRMED', {
      patch: {
        upiReference: utr,
        upiConfirmationSource: 'operator',
        upiProofFileId: input.proofFileId ?? null,
        upiApprovedBy: input.approverChatId ? String(input.approverChatId) : null,
      },
      note: 'Confirmed by operator with payment screenshot',
      data: {
        approverChatId: input.approverChatId ? String(input.approverChatId) : null,
        proofFileId: input.proofFileId,
        ocrAmountMatched: input.ocrAmountMatched,
      },
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new HttpError(409, 'UTR_ALREADY_USED', 'UTR already used');
    }
    throw err;
  }

  log.info('UPI', `Operator confirmed ${id} with UTR ${utr} by ${input.approverChatId}`);
  const done = await transitionFn(id, 'COMPLETED', { note: 'Payment completed' });
  log.info('PAYMENT', `Completed ${id}`);
  return done;
}

/**
 * Human operator indicates they cannot pay the UPI request.
 * Transitions to UPI_FAILED with reason.
 */
export async function operatorRejectUpi(
  id: string,
  reason?: string,
  approverChatId?: string | number,
  deps?: {
    getPayment?: typeof getPayment;
    transition?: typeof transition;
  },
): Promise<Payment> {
  const getPaymentFn = deps?.getPayment ?? getPayment;
  const transitionFn = deps?.transition ?? transition;

  const p = await getPaymentFn(id);
  if (p.status === 'UPI_FAILED') {
    return p;
  }
  if (p.status !== 'WAITING_FOR_UPI') {
    throw new HttpError(409, 'INVALID_STATUS', `Payment is ${p.status}; cannot reject`);
  }
  const failReason = reason?.trim() || "Operator couldn't complete the UPI payment";
  const updated = await transitionFn(id, 'UPI_FAILED', {
    patch: {
      failureReason: failReason,
      upiApprovedBy: approverChatId ? String(approverChatId) : null,
    },
    note: failReason,
    data: {
      approverChatId: approverChatId ? String(approverChatId) : null,
      rejectedByOperator: true,
    },
  });
  log.warn('UPI', `Operator rejected ${id}: ${failReason}`);
  return updated;
}

/** After a restart, pick up payments that were mid-flight. */
export async function resumeInFlight() {
  const rows = await db
    .select({ id: payments.id, status: payments.status })
    .from(payments)
    .where(inArray(payments.status, ['SOLANA_PENDING', 'SOLANA_CONFIRMED', 'UPI_LINK_CREATED', 'MESSAGE_SENT']));
  for (const r of rows) {
    log.info('PAYMENT', `Resuming ${r.id} from ${r.status}`);
    if (r.status === 'SOLANA_PENDING') background(monitorSolana(r.id), `resume monitorSolana ${r.id}`);
    else background(continueAfterSolana(r.id), `resume ${r.id}`);
  }
}
