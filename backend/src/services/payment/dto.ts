import type { Payment, PaymentEvent } from '../../db/schema.js';
import { maskContact } from '../../utils/logger.js';
import { calculateFeeInr } from '../quote/quoteService.js';
import { transferInstructions } from '../solana/solanaService.js';
import { deskFeePerMille } from '../swap/desk.js';
import { TERMINAL } from './stateMachine.js';

/** Public shape of a payment. Numbers are numbers; the contact is masked. */
/** Rows created from here on waive the SolUPI fee when the desk fee is 0 (SKR or a Seeker owner). */
export const FEE_WAIVER_SINCE = new Date('2026-12-14T21:04:30Z');

/** The SolUPI ₹ fee this payment was priced with. Older fee-free rows were still charged it. */
export function feeInrFor(p: { payToken: string | null; deskFeePerMille: number | null; createdAt: Date }, inrAmount: number): number {
  const feeFree = p.payToken !== 'USDC' && p.deskFeePerMille === 0;
  return feeFree && p.createdAt >= FEE_WAIVER_SINCE ? 0 : calculateFeeInr(inrAmount);
}

export function toPaymentDto(p: Payment, waitingForUpiSince?: string | null) {
  const inrAmount = Number(p.inrAmount);
  return {
    paymentId: p.id,
    status: p.status,
    terminal: TERMINAL.has(p.status),
    merchantName: p.merchantName,
    merchantUpi: p.merchantUpi,
    inrAmount,
    feeInr: feeInrFor(p, inrAmount),
    usdcAmount: Number(p.usdcAmount),
    exchangeRate: Number(p.exchangeRate),
    payToken: p.payToken ?? 'USDC',
    solAmount: p.solLamports ?? undefined,
    /** SPL payments: the devnet mint and the base units locked at creation. */
    payMint: p.payMint ?? undefined,
    payTokenAmount: p.payTokenAmount ?? undefined,
    /** Desk swap fee for this payment, percent: 0.5, or 0 for SKR or a Seeker owner. 0 for direct USDC.
     *  Locked on the row at creation; older rows fall back to the mint rule. */
    deskFeePct:
      p.deskFeePerMille != null ? p.deskFeePerMille / 10 : p.payToken === 'USDC' ? 0 : p.payMint ? Number(deskFeePerMille(p.payMint)) / 10 : 0.5,
    solanaSignature: p.solanaTxSignature,
    solanaStatus: p.solanaStatus,
    upiUri: p.upiUri,
    upiStatus: p.upiStatus,
    upiReference: p.upiReference,
    /** 'demo' means the UPI leg was confirmed by the DEMO button, not a bank. */
    upiConfirmationSource: p.upiConfirmationSource,
    upiProofAvailable: Boolean(p.upiProofFileId),
    waitingForUpiSince: waitingForUpiSince ?? (p as any).waitingForUpiSince ?? null,
    messageStatus: p.messageStatus,
    payerContact: p.payerContact ? maskContact(p.payerContact) : null,
    failureReason: p.failureReason,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    expiresAt: p.expiresAt.toISOString(),
    completedAt: p.completedAt?.toISOString() ?? null,
    /** How to pay: only while the payment is waiting for USDC. */
    transfer: p.status === 'CREATED' ? transferInstructions(p) : null,
  };
}

export function toEventDto(e: PaymentEvent) {
  return { type: e.type, from: e.fromStatus, to: e.toStatus, note: e.note, at: e.createdAt.toISOString() };
}
