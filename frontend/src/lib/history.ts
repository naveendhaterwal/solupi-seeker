import type { Payment } from '@/api/payments';
import type { PaymentStatus as RowStatus } from '@/components/feedback/StatusBadge';
import { parties, type Party, type Transaction } from '@/data/mock';
import { formatFallbackName, getInitials } from './format';
import { isFailure } from './paymentTimeline';

/** Backend status → the row/badge status the UI shows (icon + word). */
export function rowStatus(p: Payment): RowStatus {
  if (p.status === 'COMPLETED') return 'completed';
  // The UPI leg failed after the crypto was confirmed on chain: the money is with SolUPI, not "failed".
  if ((p.status === 'UPI_FAILED' || p.status === 'UPI_EXPIRED') && p.solanaSignature) return 'refund_due';
  if (isFailure(p.status)) return 'failed';
  return 'pending';
}

/** One backend payment as an Activity transaction. The backend's numbers always win. */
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
    events: p.events,
  };
}

/** Who a transaction was with: the known party, or one built from the backend's merchant name and UPI ID. */
export function partyFor(tx: Pick<Transaction, 'partyId' | 'merchantName'>): Party {
  const known = parties[tx.partyId];
  if (known) return known;
  const rawName = (tx.merchantName || tx.partyId || '').trim();
  const name = rawName.includes('@') ? formatFallbackName(rawName) : rawName || 'UPI Merchant';
  const initials = getInitials(name);
  return { id: tx.partyId, name, upiId: tx.partyId, category: 'UPI Merchant', initials, kind: 'merchant' };
}
