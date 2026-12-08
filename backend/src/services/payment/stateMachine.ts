import type { Payment, PaymentStatus } from '../../db/schema.js';

/**
 * The only legal moves. Anything not listed here is rejected by
 * PaymentStateService.transition — controllers never set `status` directly.
 */
export const TRANSITIONS: Record<PaymentStatus, readonly PaymentStatus[]> = {
  CREATED: ['SOLANA_PENDING', 'EXPIRED', 'CANCELLED'],
  SOLANA_PENDING: ['SOLANA_CONFIRMED', 'SOLANA_FAILED'],
  SOLANA_CONFIRMED: ['UPI_LINK_CREATED', 'UPI_LINK_FAILED'],
  UPI_LINK_FAILED: ['UPI_LINK_CREATED'], // retry
  UPI_LINK_CREATED: ['MESSAGE_SENT', 'MESSAGE_FAILED'],
  MESSAGE_FAILED: ['MESSAGE_SENT'], // retry
  MESSAGE_SENT: ['WAITING_FOR_UPI'],
  WAITING_FOR_UPI: ['UPI_CONFIRMED', 'UPI_FAILED', 'UPI_EXPIRED'],
  UPI_CONFIRMED: ['COMPLETED'],
  COMPLETED: [],
  EXPIRED: [],
  SOLANA_FAILED: [],
  UPI_FAILED: [],
  UPI_EXPIRED: [],
  CANCELLED: [],
};

/** States where nothing more will happen; clients stop polling here. */
export const TERMINAL: ReadonlySet<PaymentStatus> = new Set(
  (Object.keys(TRANSITIONS) as PaymentStatus[]).filter((s) => TRANSITIONS[s].length === 0),
);

export function canTransition(from: PaymentStatus, to: PaymentStatus) {
  return TRANSITIONS[from].includes(to);
}

/** Sub-status columns kept in step with the main status, so they can never disagree. */
export function sideEffects(to: PaymentStatus, now: Date): Partial<Payment> {
  switch (to) {
    case 'SOLANA_PENDING':
      return { solanaStatus: 'PENDING' };
    case 'SOLANA_CONFIRMED':
      return { solanaStatus: 'CONFIRMED' };
    case 'SOLANA_FAILED':
      return { solanaStatus: 'FAILED' };
    case 'UPI_LINK_CREATED':
      return { upiStatus: 'LINK_CREATED' };
    case 'MESSAGE_SENT':
      return { messageStatus: 'SENT' };
    case 'MESSAGE_FAILED':
      return { messageStatus: 'FAILED' };
    case 'WAITING_FOR_UPI':
      return { upiStatus: 'PENDING' };
    case 'UPI_CONFIRMED':
      return { upiStatus: 'CONFIRMED' };
    case 'UPI_FAILED':
      return { upiStatus: 'FAILED' };
    case 'UPI_EXPIRED':
      return { upiStatus: 'EXPIRED' };
    case 'COMPLETED':
      return { completedAt: now };
    default:
      return {};
  }
}
