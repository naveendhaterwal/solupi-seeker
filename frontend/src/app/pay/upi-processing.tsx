import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { Avatar, Button, Card, ExplorerLink, ProgressTimeline, Screen, Text, Touchable, useToast, type TimelineStep } from '@/components';
import { demoConfirmUpi } from '@/api/payments';
import { resolvePartyVisual } from '@/lib/brands';
import { explorerTxUrl } from '@/lib/explorer';
import { formatINR, formatSolLamports, formatTokenDisplay } from '@/lib/format';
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
 * Each fact once: the hero says who and how much, the timeline says where it stands
 * (the live UPI step is the one thing to look at), and demo mode is one labelled control.
 */
export default function UpiProcessingScreen() {
  const { draft, draftParty, completeDraft, balance } = useAppState();
  const toast = useToast();
  const [simulating, setSimulating] = useState(false);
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
  const steps: TimelineStep[] = [
    { title: paidLine, detail: isSol || splToken ? `Swapped to ${usdc} on Solana` : 'Confirmed on Solana', state: 'done' },
    {
      title: 'Paying the shop over UPI',
      detail: overdue ? 'Taking longer than usual. You can leave; it stays in Activity.' : 'Usually within 5 minutes',
      state: 'active',
    },
    { title: 'Bank reference (UTR)', detail: 'Appears when the shop is paid', state: 'pending' },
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
        <Avatar size={layout.avatarLg} initials={draftParty.initials} visual={resolvePartyVisual(draftParty.upiId, draftParty.name)} />
        <Text variant="serifTitle" align="center" accessibilityRole="header">
          {`Paying ${formatINR(payment.inrAmount)}`}
        </Text>
        <Text variant="body" tone="secondary" align="center" numberOfLines={1}>{`to ${draftParty.name} · ${draftParty.upiId}`}</Text>
      </View>

      <View style={styles.timeline}>
        <ProgressTimeline steps={steps} compact />
        {payment.solanaSignature ? (
          <View style={styles.explorer}>
            <ExplorerLink url={explorerTxUrl(payment.solanaSignature)} />
          </View>
        ) : null}
      </View>

      <View style={styles.flex} />

      {demoMode && payment.status === 'WAITING_FOR_UPI' && (
        <Card padded={false}>
          <Touchable
            onPress={() => { if (!simulating) void simulate(); }}
            disabled={simulating}
            accessibilityRole="button"
            accessibilityState={{ busy: simulating, disabled: simulating }}
            accessibilityLabel={simulating ? 'Simulating merchant payout, demo' : 'Simulate merchant payout. Demo only, no real rupees move.'}
            style={styles.demoRow}
          >
            <View style={styles.demoBadge}>
              <Text variant="micro" color={colors.text.primary}>DEMO</Text>
            </View>
            <Text variant="bodyMedium" color={colors.text.primary} style={styles.demoLabel} numberOfLines={1}>
              {simulating ? 'Simulating payout…' : 'Simulate merchant payout'}
            </Text>
            {simulating ? <ActivityIndicator color={colors.text.secondary} /> : null}
          </Touchable>
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: space.xl, paddingBottom: space.md },
  hero: { alignItems: 'center', gap: space.xs },
  timeline: { marginTop: space.xxl },
  explorer: { alignItems: 'flex-start', paddingLeft: space.x4 },
  flex: { flex: 1, minHeight: space.xl },
  demoRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: layout.rowMinHeight, paddingHorizontal: space.md },
  demoBadge: { paddingHorizontal: space.xs, paddingVertical: space.xxs, borderRadius: radius.pill, borderWidth: layout.hairline, borderColor: colors.hairline },
  demoLabel: { flex: 1 },
});
