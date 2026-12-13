import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';
import { Avatar, Button, ExplorerLink, Screen, StepStack, Text, Touchable, useToast, type StackStep } from '@/components';
import { demoConfirmUpi } from '@/api/payments';
import { resolvePartyVisual } from '@/lib/brands';
import { explorerTxUrl } from '@/lib/explorer';
import { formatINR, formatSolLamports, formatTokenDisplay } from '@/lib/format';
import { useBlockBack } from '@/lib/useBlockBack';
import { usePaymentStatus } from '@/lib/usePaymentStatus';
import { useAppState } from '@/state/AppState';
import { colors, layout, motion, radius, space } from '@/theme';
import { logger } from '@/lib/remoteLogger';
import { findTestToken } from '@/wallet/testTokens';

const isSolPayment = (p: { payToken?: string; transfer?: { payToken?: string } | null }) => p.payToken === 'SOL' || p.transfer?.payToken === 'SOL';

/** How long the operator usually takes. The countdown is a promise to the user, not a deadline that fails the payment. */
const OPERATOR_WINDOW_S = 5 * 60;

/**
 * Screen 14: waiting for the operator to pay the shop over UPI.
 * Each fact once: the hero says who and how much; the step stack shows only the newest step
 * (the live UPI step is the one thing to look at) with finished steps folded behind it, pull down to see them;
 * demo mode is one quiet labelled control.
 */
export default function UpiProcessingScreen() {
  const { draft, draftParty, completeDraft, balance } = useAppState();
  const toast = useToast();
  const [simulating, setSimulating] = useState(false);
  const [now, setNow] = useState(Date.now);
  const reduce = useReducedMotion();
  /** How many steps are revealed: they arrive one at a time so each finished step is seen before it folds back. */
  const [shown, setShown] = useState(1);
  const handedOff = useRef(false);
  /** Steps list open: only then does the screen scroll (a ScrollView would swallow the stack's pull-down). */
  const [stepsOpen, setStepsOpen] = useState(false);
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
    if (payment?.status === 'UPI_FAILED' || payment?.status === 'UPI_EXPIRED') {
      logger.action('UpiProcessing', `UPI payment failed with status ${payment.status}`, { paymentId: payment.paymentId, failureReason: payment.failureReason });
      // Crypto already reached SolUPI at this point, so this is "shop not paid", not "payment failed".
      const paid = isSolPayment(payment) && (payment.solAmount || payment.transfer?.solAmount)
        ? `${formatSolLamports((payment.solAmount || payment.transfer?.solAmount)!)} SOL (${payment.usdcAmount.toFixed(2)} USDC)`
        : `${payment.usdcAmount.toFixed(2)} USDC`;
      router.replace({ pathname: '/state/[kind]', params: { kind: 'not-paid', id: payment.paymentId, paid } });
    }
  }, [payment, completeDraft]);

  const completed = payment?.status === 'COMPLETED';
  const stepCount = completed ? 3 : 2;

  useEffect(() => {
    if (shown >= stepCount) return;
    const t = setTimeout(() => setShown((n) => n + 1), reduce ? 0 : motion.duration.stepHold);
    return () => clearTimeout(t);
  }, [shown, stepCount, reduce]);

  useEffect(() => {
    if (!completed || !payment || shown < stepCount || handedOff.current) return;
    handedOff.current = true;
    const t = setTimeout(() => {
      if (completeDraft(payment)) router.replace('/pay/success');
    }, reduce ? 0 : motion.duration.handoff);
    return () => clearTimeout(t);
  }, [completed, payment, shown, stepCount, reduce, completeDraft]);

  if (!draft || !draftParty || !payment) return <Redirect href="/home" />;

  const isSol = payment.payToken === 'SOL' || payment.transfer?.payToken === 'SOL';
  const solLamports = payment.solAmount || payment.transfer?.solAmount;
  const splToken = payment.payToken === 'SPL' && payment.payMint ? findTestToken(payment.payMint) : undefined;
  const usdc = `${payment.usdcAmount.toFixed(2)} USDC`;
  const demoMode = balance.config?.demoMode ?? false;

  // Counted from the server's WAITING_FOR_UPI time, so it survives app restarts and is the same in demo and operator mode.
  const waitingSinceMs = payment.waitingForUpiSince ? new Date(payment.waitingForUpiSince).getTime() : null;
  const remaining = waitingSinceMs !== null ? Math.max(0, Math.ceil((waitingSinceMs + OPERATOR_WINDOW_S * 1000 - now) / 1000)) : null;
  const overdue = remaining === 0;
  const paidLine =
    splToken && payment.payTokenAmount
      ? `Paid ${formatTokenDisplay(Number(payment.payTokenAmount) / 10 ** splToken.decimals)} ${splToken.symbol} (test)`
      : isSol
        ? `Paid ${solLamports ? formatSolLamports(solLamports) : '—'} SOL`
        : `Paid ${usdc}`;
  const steps: StackStep[] = [
    {
      key: 'crypto',
      icon: 'swap',
      title: paidLine,
      detail: isSol || splToken ? `Swapped to ${usdc} on Solana` : 'Confirmed on Solana',
      state: 'done',
      extra: payment.solanaSignature ? <ExplorerLink variant="inline" url={explorerTxUrl(payment.solanaSignature)} /> : undefined,
    },
    completed
      ? { key: 'upi', icon: 'store', title: 'Rupees sent over UPI', detail: 'Bank reference on your receipt', state: 'done' }
      : {
          key: 'upi',
          icon: 'store',
          title: 'Paying the shop over UPI',
          detail: overdue ? 'Taking longer than usual' : 'Usually within 5 minutes',
          state: 'active',
        },
    { key: 'done', icon: 'verified', title: 'Payment complete', detail: 'Opening your receipt', state: 'done' },
  ].slice(0, Math.min(shown, stepCount)) as StackStep[];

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
      scroll={stepsOpen}
      contentStyle={styles.content}
      footer={<Button label="Back to home" kind="secondary" onPress={() => router.dismissTo('/home')} />}
    >
      <View style={styles.hero}>
        <Avatar size={layout.avatarLg} initials={draftParty.initials} visual={resolvePartyVisual(draftParty.upiId, draftParty.name)} />
        <Text variant="captionMedium" tone="secondary" align="center" style={styles.kicker}>{completed ? 'Paid' : 'Paying'}</Text>
        <Text variant="amountXL" align="center" accessibilityRole="header" accessibilityLabel={`${completed ? 'Paid' : 'Paying'} ${formatINR(payment.inrAmount)} to ${draftParty.name}`}>
          {formatINR(payment.inrAmount)}
        </Text>
        <Text variant="bodyMedium" align="center" numberOfLines={1}>
          {draftParty.name}
          <Text variant="body" tone="secondary">{` · ${draftParty.upiId}`}</Text>
        </Text>
      </View>

      <View style={styles.steps}>
        <StepStack steps={steps} expanded={stepsOpen} onExpandedChange={setStepsOpen} />
        {!completed ? (
          <Text variant="caption" tone="secondary" align="center" style={styles.note}>You can leave. It stays in Activity.</Text>
        ) : null}
      </View>

      <View style={styles.flex} />

      {demoMode && payment.status === 'WAITING_FOR_UPI' && (
        <Touchable
          onPress={() => { if (!simulating) void simulate(); }}
          disabled={simulating}
          feedback="opacity"
          accessibilityRole="button"
          accessibilityState={{ busy: simulating, disabled: simulating }}
          accessibilityLabel={simulating ? 'Simulating merchant payout, demo' : 'Simulate merchant payout. Demo only, no real rupees move.'}
          style={styles.demoRow}
        >
          <Text variant="bodySMedium" tone="secondary" numberOfLines={1}>
            {simulating ? 'Simulating payout…' : 'Simulate merchant payout'}
          </Text>
          {simulating ? (
            <ActivityIndicator color={colors.text.secondary} />
          ) : (
            <View style={styles.demoBadge}>
              <Text variant="micro" tone="secondary">DEMO</Text>
            </View>
          )}
        </Touchable>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: space.xl, paddingBottom: space.md },
  hero: { alignItems: 'center', gap: space.xxs },
  kicker: { marginTop: space.md },
  steps: { marginTop: space.xxl, gap: space.md },
  note: { marginTop: space.xxs },
  flex: { flex: 1, minHeight: space.xl },
  demoRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'center', gap: space.xs, minHeight: layout.touch, paddingHorizontal: space.md },
  demoBadge: { paddingHorizontal: space.xs, borderRadius: radius.pill, borderWidth: layout.hairline, borderColor: colors.hairline },
});
