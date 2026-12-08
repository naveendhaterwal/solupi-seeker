import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';
import { Avatar, Button, ExplorerLink, ProgressTimeline, Screen, Text, TextButton, useToast, type TimelineStep } from '@/components';
import { demoConfirmUpi } from '@/api/payments';
import { resolvePartyVisual } from '@/lib/brands';
import { explorerTxUrl } from '@/lib/explorer';
import { formatINR, formatSolLamports, formatTokenAmount } from '@/lib/format';
import { useBlockBack } from '@/lib/useBlockBack';
import { usePaymentStatus } from '@/lib/usePaymentStatus';
import { useAppState } from '@/state/AppState';
import { colors, layout, radius, space } from '@/theme';
import { logger } from '@/lib/remoteLogger';
import { findTestToken } from '@/wallet/testTokens';

const isSolPayment = (p: { payToken?: string; transfer?: { payToken?: string } | null }) => p.payToken === 'SOL' || p.transfer?.payToken === 'SOL';

/** How long the operator usually takes. The countdown is a promise to the user, not a deadline that fails the payment. */
const OPERATOR_WINDOW_S = 5 * 60;

/**
 * Screen 14: waiting for the operator to pay the shop over UPI.
 * It continues the Paying screen: same centred hero and the same ProgressTimeline,
 * with the countdown as the one thing to look at.
 */
export default function UpiProcessingScreen() {
  const { draft, draftParty, completeDraft, balance } = useAppState();
  const toast = useToast();
  const [simulating, setSimulating] = useState(false);
  const reduce = useReducedMotion();
  const [now, setNow] = useState(Date.now);
  useBlockBack();

  const { payment, refresh } = usePaymentStatus(draft?.payment?.paymentId, { initial: draft?.payment ?? null });

  useEffect(() => {
    if (!payment?.waitingForUpiSince) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [payment?.waitingForUpiSince]);

  useEffect(() => {
    if (payment?.status) {
      logger.action('UpiProcessing', `Payment status: ${payment.status}`, { paymentId: payment.paymentId, upiTxId: payment.upiReference });
    }
    if (payment?.status === 'COMPLETED' && completeDraft(payment)) {
      router.replace('/pay/success');
    }
    if (payment?.status === 'UPI_FAILED' || payment?.status === 'UPI_EXPIRED') {
      logger.action('UpiProcessing', `UPI payment failed with status ${payment.status}`, { paymentId: payment.paymentId, failureReason: payment.failureReason });
      // Crypto already reached SolUPI at this point, so this is "shop not paid", not "payment failed".
      const paid = isSolPayment(payment) && (payment.solAmount || payment.transfer?.solAmount)
        ? `${formatSolLamports((payment.solAmount || payment.transfer?.solAmount)!)} SOL (${payment.usdcAmount.toFixed(2)} USDC)`
        : `${payment.usdcAmount.toFixed(2)} USDC`;
      router.replace({ pathname: '/state/[kind]', params: { kind: 'not-paid', id: payment.paymentId, paid } });
    }
  }, [payment, completeDraft]);

  if (!draft || !draftParty || !payment) return <Redirect href="/home" />;

  const isSol = payment.payToken === 'SOL' || payment.transfer?.payToken === 'SOL';
  const solLamports = payment.solAmount || payment.transfer?.solAmount;
  const splToken = payment.payToken === 'SPL' && payment.payMint ? findTestToken(payment.payMint) : undefined;
  const usdc = `${payment.usdcAmount.toFixed(2)} USDC`;
  const demoMode = balance.config?.demoMode ?? false;
  const simulated = payment.messageStatus === 'SIMULATED';

  // Counted from the server's WAITING_FOR_UPI time, so it survives app restarts and is the same in demo and operator mode.
  const waitingSinceMs = payment.waitingForUpiSince ? new Date(payment.waitingForUpiSince).getTime() : null;
  const remaining = waitingSinceMs !== null ? Math.max(0, Math.ceil((waitingSinceMs + OPERATOR_WINDOW_S * 1000 - now) / 1000)) : null;
  const overdue = remaining === 0;
  const countdown = remaining !== null ? `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}` : null;
  const elapsedPct = remaining !== null ? ((OPERATOR_WINDOW_S - remaining) / OPERATOR_WINDOW_S) * 100 : 0;

  const steps: TimelineStep[] = [
    splToken && payment.payTokenAmount
      ? {
          title: `Paid ${formatTokenAmount(Number(payment.payTokenAmount) / 10 ** splToken.decimals, splToken.decimals)} test ${splToken.symbol}`,
          detail: `Swapped to ${usdc} on Solana`,
          state: 'done',
        }
      : isSol
      ? { title: `Paid ${solLamports ? formatSolLamports(solLamports) : '—'} SOL`, detail: `Swapped to ${usdc} on Solana`, state: 'done' }
      : { title: `Paid ${usdc}`, detail: 'Confirmed on Solana', state: 'done' },
    simulated
      ? { title: 'Payment request ready', detail: 'Demo: not sent to Telegram', state: 'done' }
      : { title: 'Request sent to the SolUPI operator', state: 'done' },
    {
      title: `Paying ${draftParty.name} over UPI`,
      detail: overdue ? 'Taking longer than usual. You can leave; it stays in Activity.' : `To ${draftParty.upiId}`,
      state: 'active',
    },
    { title: 'Bank reference (UTR)', detail: 'Appears here when the shop is paid', state: 'pending' },
  ];

  const simulate = async () => {
    logger.action('UpiProcessing', 'User tapped DEMO simulate UPI approval', { paymentId: payment.paymentId });
    setSimulating(true);
    try {
      await demoConfirmUpi(payment.paymentId);
      refresh();
    } catch (err) {
      logger.error('UpiProcessing', 'Demo confirm failed', err);
      toast.show('Couldn’t simulate the approval');
    } finally {
      setSimulating(false);
    }
  };

  return (
    <Screen
      contentStyle={styles.content}
      footer={<Button label="Back to home" kind="secondary" onPress={() => router.dismissTo('/home')} />}
    >
      <View style={styles.hero}>
        <Avatar size={layout.avatar + space.lg} initials={draftParty.initials} visual={resolvePartyVisual(draftParty.upiId, draftParty.name)} />
        <Text variant="serifTitle" align="center" accessibilityRole="header">
          {`Paying ${formatINR(payment.inrAmount)}`}
        </Text>
        <Text variant="bodySemibold" align="center">{`To ${draftParty.name}`}</Text>
      </View>

      {countdown !== null && (
        <View style={styles.timer} accessible accessibilityLabel={overdue ? 'Taking longer than usual' : `About ${Math.ceil((remaining ?? 0) / 60)} minutes left`}>
          <Text variant="amountL" align="center" style={styles.tabular} accessibilityLiveRegion="none">
            {countdown}
          </Text>
          <Text variant="caption" tone="secondary" align="center">
            {overdue ? 'Taking longer than usual' : 'Usually paid within 5 minutes'}
          </Text>
          {!reduce && (
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${Math.min(100, Math.max(0, elapsedPct))}%` }]} />
            </View>
          )}
        </View>
      )}

      <View style={styles.timeline}>
        <ProgressTimeline steps={steps} compact />
      </View>

      <View style={styles.flex} />

      {demoMode && payment.status === 'WAITING_FOR_UPI' && (
        <View style={styles.demo}>
          <TextButton label={simulating ? 'Approving…' : 'Simulate merchant payout (DEMO)'} onPress={() => { if (!simulating) void simulate(); }} />
          <Text variant="caption" tone="secondary" align="center">
            Judge mode: no real rupees move.
          </Text>
        </View>
      )}
      {payment.solanaSignature && <ExplorerLink url={explorerTxUrl(payment.solanaSignature)} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: space.xl, paddingBottom: space.md },
  hero: { alignItems: 'center', gap: space.xs },
  timer: { marginTop: space.xl, alignItems: 'center', gap: space.xs },
  tabular: { fontVariant: ['tabular-nums'] },
  track: { alignSelf: 'stretch', height: layout.hairline * 3, marginTop: space.xs, backgroundColor: colors.hairline, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.action.primary, borderRadius: radius.pill },
  timeline: { marginTop: space.xl, paddingHorizontal: space.xs },
  flex: { flex: 1 },
  demo: { alignItems: 'center', gap: space.xxs, marginBottom: space.sm },
});
