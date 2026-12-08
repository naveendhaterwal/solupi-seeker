import { Redirect, router } from 'expo-router';
import { PaidMotion } from '@/components';
import { floorTokenAmount } from '@/lib/format';
import { useBlockBack } from '@/lib/useBlockBack';
import { partyFor } from '@/lib/history';
import { useAppState } from '@/state/AppState';
import { logger } from '@/lib/remoteLogger';

/**
 * Screen 05: Paid (with Phase 6 Paying / Paid motion).
 *
 * Sequence:
 * 1. Dots collapse into the disc
 * 2. The disc grows with a slight overshoot
 * 3. The check draws itself
 * 4. One ring pulse + success haptic
 * 5. Then the details block slides up to reveal Paid ₹..., To..., proof card, Share & Done
 * Reduce-motion shows the resting state without animation.
 */
export default function SuccessScreen() {
  const { lastTxId, findTx } = useAppState();
  useBlockBack();
  const tx = lastTxId ? findTx(lastTxId) : undefined;
  if (!tx) return <Redirect href="/home" />;
  const party = partyFor(tx);
  const done = () => {
    logger.action('Success', 'Tapped Done, returning home');
    router.dismissTo('/home');
  };

  const isSol = (tx as any).payToken === 'SOL' || (tx as any).token === 'SOL';
  const cryptoDisplay = isSol
    ? `${floorTokenAmount((tx as any).sol ?? 0, 4)}`
    : `${floorTokenAmount(tx.usdc, 2)}`;

  return (
    <PaidMotion
      amountInr={tx.amountInr}
      merchantName={party.name}
      payToken={isSol ? 'SOL' : 'USDC'}
      cryptoAmount={cryptoDisplay}
      upiRef={tx.upiRef}
      upiConfirmationSource={tx.upiConfirmationSource ?? (tx.demoUpi ? 'demo' : 'operator')}
      completedAt={tx.at}
      paymentId={tx.id}
      upiProofAvailable={tx.upiProofAvailable}
      onDone={done}
      onViewReceipt={() => {
        logger.action('Success', 'Tapped View receipt', { txId: tx.id });
        router.push('/pay/receipt');
      }}
    />
  );
}
