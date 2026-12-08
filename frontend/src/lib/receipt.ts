import { Share } from 'react-native';
import type { Transaction } from '@/data/mock';
import { partyFor } from './history';
import { formatDate, formatTime } from './dates';
import { formatINR, formatUSDC } from './format';

/** Plain-text receipt for the system share sheet. */
export function shareReceipt(tx: Transaction) {
  const p = partyFor(tx);
  const verb = tx.direction === 'credit' ? 'from' : 'to';
  const message = [
    `SolUPI receipt`,
    `${formatINR(tx.amountInr)} ${verb} ${p.name} (${p.upiId})`,
    `${formatDate(tx.at)}, ${formatTime(tx.at)}`,
    `${tx.direction === 'credit' ? 'Received' : 'Paid with'} ${formatUSDC(tx.usdc)}`,
    tx.upiRef ? `UPI ref ${tx.upiRef}` : null,
    tx.signature ? `Solana tx ${tx.signature}` : null,
  ]
    .filter(Boolean)
    .join('\n');
  return Share.share({ message }).catch(() => {});
}
