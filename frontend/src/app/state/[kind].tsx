import { StyleSheet } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { AppHeader, Card, DetailRow, ErrorState, Screen, StateView } from '@/components';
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
          title="Your Solana wallet is ready"
          body="Tap Get test funds in Wallet for free test SOL, USDC and tokens, then pay any UPI QR."
          primary={{
            label: 'Continue',
            icon: 'forward',
            onPress: () => {
              dispatch({ type: 'onboarded' });
              router.replace('/home');
            },
          }}
        >
          {/* The network is a fact the user must not miss before paying: its own row, not a clause in the body. */}
          <Card>
            <DetailRow label="Network" value="Solana devnet" sub="Test money only. No real funds move." />
          </Card>
        </StateView>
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
          // Say exactly where the money is and what the person does next. There is no automatic refund, so don't imply one.
          body={`Your ${paid ?? 'payment'} reached SolUPI on Solana, but the rupee payment to the shop didn't go through. SolUPI holds it; it isn't sent back on its own. To get it back, send the payment ID below through Profile, Help and support.`}
          primary={{ label: 'View in Activity', onPress: () => router.dismissTo('/activity') }}
          secondary={{ label: 'Back to home', onPress: home }}
        >
          {id ? (
            <Card>
              {/* "0.004213 SOL (0.56 USDC)": the USDC goes on its own line so it fits a 360pt screen. */}
              {paid ? <DetailRow label="Held by SolUPI" value={paid.split(' (')[0]} sub={paid.includes(' (') ? paid.split(' (')[1].replace(/\)$/, '') : undefined} /> : null}
              <DetailRow label="Payment ID" value={id} copyable />
            </Card>
          ) : null}
        </ErrorState>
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
