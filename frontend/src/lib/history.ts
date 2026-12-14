import type { SwapRecord } from '@/api/swap';
import type { Payment } from '@/api/payments';
import type { PaymentStatus as RowStatus } from '@/components/feedback/StatusBadge';
import { parties, type Party, type Transaction } from '@/data/mock';
import { formatFallbackName, formatSolLamports, formatTokenAmount, formatTokenDisplay, getInitials } from './format';
import { findTestToken } from '@/wallet/testTokens';
import { cleanPayeeName } from '@/services/upi/merchantName';
import { isFailure } from './paymentTimeline';

/** Backend status → the row/badge status the UI shows (icon + word). */
export function rowStatus(p: Payment): RowStatus {
  if (p.status === 'COMPLETED') return 'completed';
  // The UPI leg failed after the crypto was confirmed on chain: the money is with SolUPI, not "failed".
  if ((p.status === 'UPI_FAILED' || p.status === 'UPI_EXPIRED') && p.solanaSignature) return 'refund_due';
  if (isFailure(p.status)) return 'failed';
  return 'pending';
}

/** What left the wallet for this payment, in the token actually used. */
export function paidWith(p: Pick<Payment, 'payToken' | 'usdcAmount' | 'solAmount' | 'payMint' | 'payTokenAmount'>): string {
  if (p.payToken === 'SOL' && p.solAmount) return `${formatSolLamports(p.solAmount)} SOL`;
  const t = p.payToken === 'SPL' && p.payMint ? findTestToken(p.payMint) : undefined;
  if (t && p.payTokenAmount) return `${formatTokenDisplay(Number(p.payTokenAmount) / 10 ** t.decimals)} test ${t.symbol}`;
  return `${p.usdcAmount.toFixed(2)} USDC`;
}

/** One backend payment as an Activity transaction. The backend's numbers always win. */
/** A desk swap as an Activity row. ₹ is its USDC side at today's USDC price, or 0 when unknown. */
export function swapToTransaction(s: SwapRecord, inrPerUsdc: number | null): Transaction {
  const toUsdc = s.direction === 'SOL_TO_USDC';
  return {
    id: `swap:${s.signature}`,
    kind: 'swap',
    partyId: 'swap',
    merchantName: toUsdc ? 'Swapped SOL to USDC' : 'Swapped USDC to SOL',
    amountInr: inrPerUsdc ? Math.round(s.usdcAmount * inrPerUsdc * 100) / 100 : 0,
    usdc: s.usdcAmount,
    direction: 'debit',
    status: 'completed',
    at: new Date(s.at ?? Date.now()).toISOString(),
    upiRef: '',
    signature: s.signature,
    paidWith: toUsdc ? `${formatTokenAmount(s.solAmount, 6)} SOL` : `${formatTokenAmount(s.usdcAmount, 6)} USDC`,
  };
}

export function paymentToTransaction(p: Payment): Transaction {
  return {
    id: p.paymentId,
    partyId: p.merchantUpi,
    merchantName: p.merchantName,
    amountInr: p.inrAmount,
    feeInr: p.feeInr,
    usdc: p.usdcAmount,
    direction: 'debit',
    status: rowStatus(p),
    at: p.completedAt ?? p.updatedAt,
    upiRef: p.upiReference ?? '',
    signature: p.solanaSignature ?? '',
    rate: p.exchangeRate,
    demoUpi: p.upiConfirmationSource === 'demo',
    upiConfirmationSource: p.upiConfirmationSource,
    upiProofAvailable: p.upiProofAvailable,
    waitingForUpiSince: p.waitingForUpiSince,
    paidWith: paidWith(p),
    events: p.events,
  };
}

/** Who a transaction was with: the known party, or one built from the backend's merchant name and UPI ID. */
export function partyFor(tx: Pick<Transaction, 'partyId' | 'merchantName' | 'kind'>): Party {
  if (tx.kind === 'swap') {
    const name = tx.merchantName ?? 'Swap';
    return { id: tx.partyId, name, upiId: '', category: 'Swap', initials: 'SW', kind: 'merchant' };
  }
  const known = parties[tx.partyId];
  if (known) return known;
  const rawName = (tx.merchantName || tx.partyId || '').trim();
  const name = rawName.includes('@')
    ? formatFallbackName(rawName)
    : cleanPayeeName(rawName, tx.partyId) ?? (tx.partyId?.includes('@') ? formatFallbackName(tx.partyId) : 'UPI merchant');
  const initials = getInitials(name);
  return { id: tx.partyId, name, upiId: tx.partyId, category: 'UPI Merchant', initials, kind: 'merchant' };
}
