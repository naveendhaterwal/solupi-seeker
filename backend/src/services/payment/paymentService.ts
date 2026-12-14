import { and, asc, desc, eq, inArray, notInArray } from 'drizzle-orm';
import { env } from '../../config/env.js';
import { db } from '../../db/client.js';
import { paymentEvents, payments, users, type Payment, type PaymentEvent } from '../../db/schema.js';
import { newPaymentId } from '../../utils/ids.js';
import { HttpError, notFound } from '../../utils/errors.js';
import { log, maskContact } from '../../utils/logger.js';
import { toBaseUnits } from '../../utils/money.js';
import { quoteInr } from '../quote/quoteService.js';
import { isSeekerOwnerForFee } from '../seeker/seekerService.js';
import { buildPayWithSolTx, buildPayWithTokenTx, deskFeePerMille, rebuildPayWithSolTx, rebuildPayWithTokenTx, type PayWithSolResult } from '../swap/desk.js';
import { transition } from './paymentStateService.js';

/** How long a SOL or token price stays signable: the app's 120 s lock plus 60 s for the wallet. */
export const DESK_PRICE_LOCK_MS = 180_000;

export type CreatePaymentInput = {
  merchantName: string;
  merchantUpi: string;
  inrAmount: number;
  payerContact?: string;
  walletAddress: string;
  payToken?: 'USDC' | 'SOL' | 'SPL';
  payMint?: string;
};

export async function createPayment(input: CreatePaymentInput): Promise<Payment> {
  // Seeker perks: paying with SKR, or holding the Genesis Token, means no fee on a swapped payment,
  // neither the desk swap fee nor the SolUPI ₹ fee. "0% fee" on screen must be true on chain.
  const swapped = input.payToken === 'SOL' || input.payToken === 'SPL';
  const seekerOwner = swapped ? await isSeekerOwnerForFee(input.walletAddress) : false;
  const feePerMille: bigint | undefined = seekerOwner ? 0n : undefined;
  const payingWithSkr = input.payToken === 'SPL' && deskFeePerMille(input.payMint ?? '') === 0n;
  const waiveFee = swapped && (seekerOwner || payingWithSkr);

  // The amount the user owes is priced here, never taken from the client.
  const quote = await quoteInr(input.inrAmount, { waiveFee });
  const id = newPaymentId();
  const expiresAt = new Date(Date.now() + env.QUOTE_TTL_SECONDS * 1000);

  let solResult: PayWithSolResult | null = null;
  if (input.payToken === 'SOL') {
    solResult = await buildPayWithSolTx({
      paymentId: id,
      payerWallet: input.walletAddress,
      usdcAmountBase: toBaseUnits(quote.usdcAmount, env.USDC_DECIMALS),
      feePerMille,
    });
  }
  // SPL test tokens: CoinGecko prices the token; the amount is locked on the payment row.
  let tokenResult: { tokenAmount: string; mint: string } | null = null;
  if (input.payToken === 'SPL') {
    tokenResult = await buildPayWithTokenTx({
      paymentId: id,
      payerWallet: input.walletAddress,
      usdcAmountBase: toBaseUnits(quote.usdcAmount, env.USDC_DECIMALS),
      mint: input.payMint ?? '',
      feePerMille,
    });
  }

  const payment = await db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({ walletAddress: input.walletAddress })
      .onConflictDoUpdate({ target: users.walletAddress, set: { updatedAt: new Date() } })
      .returning();

    const [created] = await tx
      .insert(payments)
      .values({
        id,
        userId: user!.id,
        merchantName: input.merchantName,
        merchantUpi: input.merchantUpi,
        inrAmount: quote.inrAmount.toFixed(2),
        usdcAmount: quote.usdcAmount.toFixed(6),
        exchangeRate: quote.exchangeRate.toFixed(4),
        payToken: input.payToken ?? 'USDC',
        solLamports: solResult?.solAmount ?? null,
        payMint: tokenResult?.mint ?? null,
        payTokenAmount: tokenResult?.tokenAmount ?? null,
        deskFeePerMille: !swapped ? 0 : seekerOwner ? 0 : input.payToken === 'SPL' ? Number(deskFeePerMille(input.payMint ?? '')) : 5,
        payerContact: input.payerContact ?? null,
        expiresAt,
      })
      .returning();

    await tx.insert(paymentEvents).values({
      paymentId: id,
      type: 'PAYMENT_CREATED',
      toStatus: 'CREATED',
      note: 'Payment created',
      data: {
        quoteSource: quote.source,
        feeInr: quote.feeInr,
        payToken: input.payToken ?? 'USDC',
        solAmount: solResult?.solAmount,
        payMint: tokenResult?.mint,
        payTokenAmount: tokenResult?.tokenAmount,
      },
    });
    return created!;
  });

  log.info('PAYMENT', `Created ${id}`, {
    inr: quote.inrAmount,
    feeInr: quote.feeInr,
    usdc: quote.usdcAmount,
    rate: quote.exchangeRate,
    payToken: input.payToken ?? 'USDC',
    solAmount: solResult?.solAmount,
    payMint: tokenResult?.mint,
    payTokenAmount: tokenResult?.tokenAmount,
    payer: input.payerContact ? maskContact(input.payerContact) : null,
  });
  return payment;
}

/**
 * Reads a payment, applying time-based expiry first: an unpaid quote expires,
 * and so does a UPI request the payer never approved.
 */
export async function getPayment(id: string): Promise<Payment> {
  const [payment] = await db.select().from(payments).where(eq(payments.id, id));
  if (!payment) throw notFound('Payment');

  const expired = payment.expiresAt.getTime() <= Date.now();
  if (expired && payment.status === 'CREATED') {
    return transition(id, 'EXPIRED', { note: 'Quote expired before USDC was sent' });
  }
  if (expired && payment.status === 'WAITING_FOR_UPI') {
    return transition(id, 'UPI_EXPIRED', { note: 'Payer did not approve the UPI request in time' });
  }
  return payment;
}

export async function cancelPayment(id: string): Promise<Payment> {
  await getPayment(id); // 404 + lazy expiry
  return transition(id, 'CANCELLED', { note: 'Cancelled by user' });
}

export async function getEvents(id: string): Promise<PaymentEvent[]> {
  return db.select().from(paymentEvents).where(eq(paymentEvents.paymentId, id)).orderBy(asc(paymentEvents.id));
}

/** Statuses where no money ever moved: hidden from history. */
const NEVER_PAID = ['CREATED', 'EXPIRED', 'CANCELLED'] as const;

/** A wallet's payment history, newest first: every payment that got as far as a signed USDC transfer. */
export async function listPaymentsForWallet(walletAddress: string, limit = 50): Promise<Payment[]> {
  const rows = await db
    .select({ payment: payments })
    .from(payments)
    .innerJoin(users, eq(users.id, payments.userId))
    .where(and(eq(users.walletAddress, walletAddress), notInArray(payments.status, [...NEVER_PAID])))
    .orderBy(desc(payments.createdAt))
    .limit(limit);
  return rows.map((r) => r.payment);
}

export type LatestProof = { signature: string; at: string };

/** Public proof for the website: the newest payment whose Solana leg is confirmed.
 *  Only the signature and time, which are public on chain anyway; never the wallet, amount or UPI ID. */
export function toLatestProof(row: Pick<Payment, 'solanaTxSignature' | 'createdAt'> | undefined): LatestProof | null {
  if (!row?.solanaTxSignature) return null;
  return { signature: row.solanaTxSignature, at: row.createdAt.toISOString() };
}

export async function getLatestProof(): Promise<LatestProof | null> {
  const [row] = await db
    .select({ solanaTxSignature: payments.solanaTxSignature, createdAt: payments.createdAt })
    .from(payments)
    .where(eq(payments.solanaStatus, 'CONFIRMED'))
    .orderBy(desc(payments.createdAt))
    .limit(1);
  return toLatestProof(row);
}

/** Looks up the time the payment entered WAITING_FOR_UPI from its append-only events. */
export async function getWaitingForUpiSince(id: string): Promise<string | null> {
  const [row] = await db
    .select({ createdAt: paymentEvents.createdAt })
    .from(paymentEvents)
    .where(and(eq(paymentEvents.paymentId, id), eq(paymentEvents.toStatus, 'WAITING_FOR_UPI')))
    .orderBy(desc(paymentEvents.createdAt))
    .limit(1);
  return row ? row.createdAt.toISOString() : null;
}

/** Batch lookup of WAITING_FOR_UPI event times for a set of payments. */
export async function getWaitingForUpiMap(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({ paymentId: paymentEvents.paymentId, createdAt: paymentEvents.createdAt })
    .from(paymentEvents)
    .where(and(inArray(paymentEvents.paymentId, ids), eq(paymentEvents.toStatus, 'WAITING_FOR_UPI')))
    .orderBy(desc(paymentEvents.createdAt));
  const map = new Map<string, string>();
  for (const r of rows) {
    if (!map.has(r.paymentId)) {
      map.set(r.paymentId, r.createdAt.toISOString());
    }
  }
  return map;
}

/**
 * A fresh desk-signed transaction for a SOL or SPL-token payment, built at signing time (blockhashes
 * expire in ~60-90 s). The amount is the one locked at creation, so the user pays exactly what Confirm showed.
 */
export async function solPaymentTx(id: string): Promise<string> {
  const payment = await getPayment(id);
  const isSol = payment.payToken === 'SOL' && Boolean(payment.solLamports);
  const isSpl = payment.payToken === 'SPL' && Boolean(payment.payMint && payment.payTokenAmount);
  if (!isSol && !isSpl) {
    throw new HttpError(409, 'NOT_A_DESK_PAYMENT', 'This payment is paid directly in USDC');
  }
  if (payment.status !== 'CREATED') {
    throw new HttpError(409, 'INVALID_STATUS', `Payment is ${payment.status}; a transaction can only be built before it is paid`);
  }
  // The app locks a desk price for 120 s; allow 60 s more for the wallet approval. After that the price is stale.
  if (Date.now() - payment.createdAt.getTime() > DESK_PRICE_LOCK_MS) {
    throw new HttpError(409, 'QUOTE_EXPIRED', 'This price has expired. Go back and refresh the price.');
  }
  const [payer] = await db.select({ walletAddress: users.walletAddress }).from(users).where(eq(users.id, payment.userId));
  if (!payer) throw notFound('Payer');
  const usdcAmountBase = toBaseUnits(payment.usdcAmount, env.USDC_DECIMALS);
  if (isSpl) {
    return rebuildPayWithTokenTx({
      paymentId: payment.id,
      payerWallet: payer.walletAddress,
      mint: payment.payMint!,
      tokenAmount: BigInt(payment.payTokenAmount!),
      usdcAmountBase,
    });
  }
  return rebuildPayWithSolTx({
    paymentId: payment.id,
    payerWallet: payer.walletAddress,
    solAmountLamports: BigInt(payment.solLamports!),
    usdcAmountBase,
  });
}
