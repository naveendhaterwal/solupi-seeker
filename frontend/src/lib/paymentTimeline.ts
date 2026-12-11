import type { Payment, PaymentStatus } from '@/api/payments';
import type { StepState, TimelineStep } from '@/components/payment/ProgressTimeline';

/**
 * Backend status → what the user sees. One mapping for every payment screen,
 * so the copy can never claim more than the backend has confirmed.
 */

/** Where the app is before the backend has a signature to work with. */
export type WalletPhase = 'approval' | 'signing' | 'submitted';

const ORDER: PaymentStatus[] = ['CREATED', 'SOLANA_PENDING', 'SOLANA_CONFIRMED', 'UPI_LINK_CREATED', 'MESSAGE_SENT', 'WAITING_FOR_UPI', 'UPI_CONFIRMED', 'COMPLETED'];
const at = (s: PaymentStatus) => ORDER.indexOf(s);

function stage(p: Pick<Payment, 'status'>): number {
  // Failures sit on the step that failed.
  switch (p.status) {
    case 'SOLANA_FAILED':
      return at('SOLANA_PENDING');
    case 'UPI_LINK_FAILED':
    case 'MESSAGE_FAILED':
      return at('SOLANA_CONFIRMED');
    case 'UPI_FAILED':
    case 'UPI_EXPIRED':
      return at('WAITING_FOR_UPI');
    case 'EXPIRED':
    case 'CANCELLED':
      return at('CREATED');
    default:
      return at(p.status);
  }
}

export function isFailure(s: PaymentStatus) {
  return ['EXPIRED', 'SOLANA_FAILED', 'UPI_LINK_FAILED', 'MESSAGE_FAILED', 'UPI_FAILED', 'UPI_EXPIRED', 'CANCELLED'].includes(s);
}

/** `symbol` is the token being paid (SOL, BONK, USDC…), so the approval step names what the wallet will show. */
export function timelineFor(p: Pick<Payment, 'status' | 'messageStatus'>, wallet: WalletPhase, symbol = 'USDC'): TimelineStep[] {
  const s = stage(p);
  const failed = isFailure(p.status);
  const state = (done: boolean, active: boolean, failedHere = false): StepState => (failedHere ? 'failed' : done ? 'done' : active ? 'active' : 'pending');
  const simulated = p.messageStatus === 'SIMULATED';

  const walletDone = s >= at('SOLANA_PENDING');
  const solanaDone = s >= at('SOLANA_CONFIRMED') && p.status !== 'SOLANA_FAILED';
  const requestDone = s >= at('MESSAGE_SENT');
  const merchantDone = p.status === 'COMPLETED';

  return [
    { title: 'Payment created', detail: 'Quote locked by SolUPI', state: 'done' },
    {
      title: walletDone ? 'Wallet payment approved' : 'Waiting for wallet approval',
      detail: walletDone ? undefined : wallet === 'signing' ? 'Signing with your wallet…' : `Approve the ${symbol} payment`,
      state: state(walletDone, !failed),
    },
    {
      title: solanaDone ? 'Solana transaction confirmed' : p.status === 'SOLANA_FAILED' ? 'Solana confirmation failed' : walletDone ? 'Confirming Solana transaction' : 'Solana confirmation',
      detail: p.status === 'SOLANA_PENDING' ? 'Waiting for blockchain confirmation' : undefined,
      state: state(solanaDone, p.status === 'SOLANA_PENDING', p.status === 'SOLANA_FAILED'),
    },
    {
      title: requestDone
        ? simulated
          ? 'UPI payment request ready'
          : 'UPI payment request sent'
        : p.status === 'MESSAGE_FAILED'
          ? 'Payment request not delivered'
          : p.status === 'UPI_LINK_FAILED'
            ? 'Payment request failed'
            : solanaDone
              ? 'Sending UPI payment request'
              : 'UPI payment request',
      detail: requestDone && simulated ? 'Demo: not delivered, open it from the demo panel' : undefined,
      state: state(requestDone, solanaDone && !failed, p.status === 'MESSAGE_FAILED' || p.status === 'UPI_LINK_FAILED'),
    },
    {
      title: merchantDone ? 'Merchant received INR' : p.status === 'UPI_EXPIRED' ? 'UPI request expired' : requestDone ? 'Waiting for payer approval' : 'Merchant confirmation',
      state: state(merchantDone, requestDone && !failed && !merchantDone, p.status === 'UPI_EXPIRED' || p.status === 'UPI_FAILED'),
    },
  ];
}

/** One line under the title, in the order of Phase 11 of the brief. */
export function headlineFor(p: Pick<Payment, 'status' | 'messageStatus'>, wallet: WalletPhase): string {
  switch (p.status) {
    case 'CREATED':
      return wallet === 'signing' ? 'Waiting for your wallet…' : 'Approve the payment to continue.';
    case 'SOLANA_PENDING':
      return 'Confirming your USDC payment…';
    case 'SOLANA_CONFIRMED':
      return 'USDC payment confirmed.';
    case 'UPI_LINK_CREATED':
      return 'UPI payment request created.';
    case 'MESSAGE_SENT':
      return p.messageStatus === 'SIMULATED' ? 'UPI payment request ready (DEMO).' : 'Payment request sent to your payer.';
    case 'WAITING_FOR_UPI':
      return 'Waiting for UPI approval…';
    case 'UPI_CONFIRMED':
      return 'Merchant payment confirmed.';
    case 'COMPLETED':
      return 'Payment successful.';
    case 'SOLANA_FAILED':
      return 'We couldn’t verify the transaction.';
    case 'UPI_LINK_FAILED':
      return 'We couldn’t create the payment request.';
    case 'MESSAGE_FAILED':
      return 'Payment request created, but we couldn’t deliver it.';
    case 'UPI_EXPIRED':
      return 'The payer didn’t approve in time.';
    case 'UPI_FAILED':
      return 'The UPI payment failed.';
    case 'EXPIRED':
      return 'This quote expired. No USDC left your wallet.';
    case 'CANCELLED':
      return 'Payment cancelled.';
  }
}

export function progressOf(steps: TimelineStep[]) {
  return steps.filter((s) => s.state === 'done').length / steps.length;
}
