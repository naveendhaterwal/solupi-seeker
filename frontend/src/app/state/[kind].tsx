import { StyleSheet } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { AppHeader, Card, DetailRow, ErrorState, Screen, StateView, useToast } from '@/components';
import { NETWORK } from '@/data/mock';
import { floorTokenAmount, shortAddress } from '@/lib/format';
import { useAppState } from '@/state/AppState';
import { useTestFunds } from '@/wallet';
import { brandArt, space } from '@/theme';

type Kind = 'invalid-qr' | 'insufficient' | 'failed' | 'not-paid' | 'network' | 'pending' | 'wallet-ready';
const KINDS: Kind[] = ['invalid-qr', 'insufficient', 'failed', 'not-paid', 'network', 'pending', 'wallet-ready'];

/**
 * One route for every full-screen problem state. Each says what happened,
 * whether money moved, and the single next step.
 */
export default function StateScreen() {
  const { kind, needed: neededParam, id, paid } = useLocalSearchParams<{ kind: string; needed?: string; id?: string; paid?: string }>();
  const { usdc, draftUsdc, draft, dispatch, wallet } = useAppState();
  const toast = useToast();
  const { funding, getTestFunds } = useTestFunds(wallet.address);
  if (!KINDS.includes(kind as Kind)) return <Redirect href="/home" />;
  const home = () => router.dismissTo('/home');
  const finishOnboarding = () => {
    dispatch({ type: 'onboarded' });
    router.replace('/home');
  };
  // The one thing a new devnet wallet needs before it can pay: test funds, in the same tap as "go".
  const fundAndStart = async () => {
    const res = await getTestFunds();
    if (res.ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      toast.show('Test funds on the way: SOL, BONK, JUP, SKR and USDC');
      finishOnboarding();
    } else {
      // Stay here: the user can retry or skip, and the Pay screen offers the same airdrop.
      toast.show(res.message, 'alert');
    }
  };
  const devnet = NETWORK === 'Devnet';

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
          tone="identity"
          icon="check"
          art={brandArt.walletReady}
          artLabel="Rupee tile with SOL, USDC, BONK and JUP coins"
          title="Your wallet is ready"
          body={devnet
            ? 'Pay any UPI QR with SOL, BONK, JUP, SKR or USDC.'
            : 'Pay any UPI QR with the tokens you hold. The shop gets rupees.'}
          primary={devnet
            ? { label: funding ? 'Sending test funds…' : 'Get test funds', icon: 'airdrop', loading: funding, onPress: () => void fundAndStart() }
            : { label: 'Continue', icon: 'forward', onPress: finishOnboarding }}
          secondary={devnet ? { label: 'Skip for now', quiet: true, onPress: finishOnboarding } : undefined}
        >
          {/* The network is a fact the user must not miss before paying: its own row, not a clause in the body. */}
          <Card>
            {wallet.address ? <DetailRow label="Wallet" value={shortAddress(wallet.address, 4, 4)} copyValue={wallet.address} copyable /> : null}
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
