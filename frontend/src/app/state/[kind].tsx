import { StyleSheet } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { AppHeader, ErrorState, Screen, StateView } from '@/components';
import { floorTokenAmount } from '@/lib/format';
import { useAppState } from '@/state/AppState';
import { space } from '@/theme';

type Kind = 'invalid-qr' | 'insufficient' | 'failed' | 'not-paid' | 'network' | 'pending' | 'wallet-ready';
const KINDS: Kind[] = ['invalid-qr', 'insufficient', 'failed', 'not-paid', 'network', 'pending', 'wallet-ready'];

/**
 * One route for every full-screen problem state. Each says what happened,
 * whether money moved, and the single next step.
 */
export default function StateScreen() {
  const { kind, needed: neededParam, id, paid } = useLocalSearchParams<{ kind: string; needed?: string; id?: string; paid?: string }>();
  const { usdc, draftUsdc, draft, dispatch } = useAppState();
  if (!KINDS.includes(kind as Kind)) return <Redirect href="/home" />;
  const home = () => router.dismissTo('/home');

  // Real numbers only: the breakdown shows when there is a payment being built.
  const paramVal = neededParam !== undefined ? Number(neededParam) : NaN;
  const needed = !isNaN(paramVal) ? paramVal : (draft ? draftUsdc : 0);
  const available = usdc;

  const insufficientBody = needed > 0
    ? `This payment needs ${floorTokenAmount(needed, 2)} USDC. Your wallet has ${floorTokenAmount(available, 2)} USDC. Add USDC or pay a smaller amount.`
    : "Your wallet doesn't have enough USDC for this payment. Add USDC or pay a smaller amount.";

  return (
    <Screen header={kind === 'wallet-ready' ? undefined : <AppHeader leading="close" onLeading={home} />} contentStyle={styles.content}>
      {kind === 'wallet-ready' && (
        <StateView
          tone="success"
          icon="checkCircle"
          title="Your Solana wallet is ready."
          body="It lives on this phone, on Solana devnet. Tap Get test funds in Wallet for free test SOL, USDC and tokens, then pay any UPI QR."
          primary={{
            label: 'Continue',
            icon: 'forward',
            onPress: () => {
              dispatch({ type: 'onboarded' });
              router.replace('/home');
            },
          }}
        />
      )}

      {kind === 'invalid-qr' && (
        <ErrorState
          icon="scanQr"
          title="This is not a UPI QR"
          body="Try another QR, or enter the shop's UPI ID."
          primary={{ label: 'Scan again', onPress: () => router.replace('/pay/scan') }}
          secondary={{ label: 'Enter UPI ID', onPress: () => router.replace('/pay/to') }}
        />
      )}

      {kind === 'insufficient' && (
        <ErrorState
          tone="warning"
          icon="wallet"
          title="Not enough USDC"
          body={insufficientBody}
          primary={{ label: 'Add USDC', onPress: () => router.replace('/wallet/receive') }}
          secondary={{ label: 'Back to home', onPress: home }}
        />
      )}

      {kind === 'failed' && (
        <ErrorState
          icon="close"
          title="Payment failed"
          body="The payment did not go through. No USDC left your wallet."
          primary={{ label: 'Try again', onPress: () => router.replace(draft ? '/pay/confirm' : '/pay/scan') }}
          secondary={{ label: 'Back to home', onPress: home }}
        />
      )}

      {/* The crypto reached SolUPI but the shop was never paid. Never say "nothing left your wallet" here,
          and never offer "Try again": that would charge the user a second time. */}
      {kind === 'not-paid' && (
        <ErrorState
          tone="warning"
          icon="alert"
          title="The shop wasn't paid"
          body={`Your ${paid ?? 'payment'} reached SolUPI on Solana, but the shop wasn't paid in time. The money is held by SolUPI, not lost. Keep payment ID ${id ?? ''} to get it back.`}
          primary={{ label: 'View in Activity', onPress: () => router.dismissTo('/activity') }}
          secondary={{ label: 'Back to home', onPress: home }}
        />
      )}

      {kind === 'network' && (
        <ErrorState
          tone="warning"
          icon="offline"
          title="No connection"
          body="Check your internet. Your payment has not started, so nothing was charged."
          primary={{ label: 'Try again', onPress: () => (router.canGoBack() ? router.back() : home()) }}
          secondary={{ label: 'Back to home', onPress: home }}
        />
      )}

      {kind === 'pending' && (
        <StateView
          tone="warning"
          icon="pending"
          title="Payment pending"
          body="Your USDC arrived. The rupee payment to the shop isn't confirmed yet. Check Activity for updates."
          primary={{ label: 'View activity', icon: 'activity', onPress: () => router.dismissTo('/activity') }}
          secondary={{ label: 'Back to home', onPress: home }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { justifyContent: 'center' },
  breakdown: { gap: space.xxs },
});
