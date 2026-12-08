import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { AppHeader, Card, Icon, ProofViewerModal, Screen, Text, Touchable, useToast } from '@/components';
import { getPaymentProofUrl, getPaymentStatus, type Payment } from '@/api/payments';
import { parties, registerParty, type Transaction } from '@/data/mock';
import { explorerTxUrl, openExplorer } from '@/lib/explorer';
import { calculateFeeInr, formatINR, formatUSDC, shortAddress } from '@/lib/format';
import { shareReceipt } from '@/lib/receipt';
import { usePaymentStatus } from '@/lib/usePaymentStatus';
import { useAppState } from '@/state/AppState';
import { colors, fonts, layout, radius, space } from '@/theme';

export default function PaymentDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { findTx } = useAppState();
  const toast = useToast();
  const [proofOpen, setProofOpen] = useState(false);
  const tx = id ? findTx(id) : undefined;
  const [backendPayment, setBackendPayment] = useState<Payment | null>(null);

  const { payment: polledPayment } = usePaymentStatus(id, {
    enabled: !!id && id.startsWith('SP-'),
    initial: backendPayment,
  });
  const currentPayment = polledPayment ?? backendPayment;

  useEffect(() => {
    if (id && id.startsWith('SP-') && !backendPayment) {
      getPaymentStatus(id)
        .then((p) => {
          setBackendPayment(p);
          if (p.merchantUpi && !parties[p.merchantUpi]) {
            registerParty({
              id: p.merchantUpi,
              name: p.merchantName,
              upiId: p.merchantUpi,
              category: 'UPI Merchant',
              initials: p.merchantName.slice(0, 2).toUpperCase(),
              kind: 'merchant',
              verified: true,
            });
          }
        })
        .catch(() => {});
    }
  }, [id, backendPayment]);

  if (!tx && !currentPayment) return <Redirect href="/activity" />;

  const pmt = currentPayment;
  const currentTx: Transaction = tx ?? {
    id: pmt!.paymentId,
    partyId: pmt!.merchantUpi,
    amountInr: pmt!.inrAmount,
    feeInr: pmt!.feeInr,
    usdc: pmt!.usdcAmount,
    direction: 'debit',
    status:
      pmt!.status === 'COMPLETED'
        ? 'completed'
        : pmt!.status.endsWith('FAILED')
          ? 'failed'
          : 'pending',
    at: pmt!.completedAt ?? pmt!.createdAt,
    upiRef: pmt!.upiReference ?? '',
    signature: pmt!.solanaSignature ?? '',
    rate: pmt!.exchangeRate,
    demoUpi: pmt!.upiConfirmationSource === 'demo',
    upiConfirmationSource: pmt!.upiConfirmationSource,
    upiProofAvailable: pmt?.upiProofAvailable,
    waitingForUpiSince: pmt?.waitingForUpiSince,
    events: pmt!.events,
  };

  const p = parties[currentTx.partyId] ?? {
    id: currentTx.partyId,
    name: pmt?.merchantName ?? currentTx.partyId,
    upiId: pmt?.merchantUpi ?? currentTx.partyId,
    category: 'UPI Merchant',
    initials: (pmt?.merchantName ?? currentTx.partyId).slice(0, 2).toUpperCase(),
    kind: 'merchant',
  };

  const isPending = currentTx.status === 'pending' || pmt?.status === 'WAITING_FOR_UPI';
  const isFailed = currentTx.status === 'failed' || (pmt && pmt.status.endsWith('FAILED'));
  const isCompleted = currentTx.status === 'completed' || pmt?.status === 'COMPLETED';

  const feeInr = currentTx.feeInr ?? calculateFeeInr(currentTx.amountInr);
  const confirmationSource = currentTx.upiConfirmationSource ?? (pmt?.upiConfirmationSource ?? (currentTx.demoUpi ? 'demo' : 'operator'));
  const isOperator = confirmationSource === 'operator';
  const isDemo = confirmationSource === 'demo' || currentTx.demoUpi;

  const upiRef = currentTx.upiRef || pmt?.upiReference || '';
  // "Simulated (DEMO)" is the sub line under the value, so the reference itself stays short enough to fit.
  const upiRefDisplay = upiRef
    ? upiRef
    : isPending
      ? 'Pending'
      : '—';

  const statusLabel = isCompleted ? 'Paid' : isFailed ? 'Failed' : 'Pending';
  const statusColor = isCompleted
    ? colors.status.success.fg
    : isFailed
      ? colors.status.error.fg
      : colors.status.warning.fg;

  const heroTitle = isPending
    ? `Paying ${formatINR(currentTx.amountInr)}`
    : isFailed
      ? `Failed ${formatINR(currentTx.amountInr)}`
      : `Paid ${formatINR(currentTx.amountInr)}`;

  return (
    <Screen
      header={
        <AppHeader
          title="Payment details"
          trailing={{
            icon: 'share',
            label: 'Share receipt',
            onPress: () => shareReceipt(currentTx),
          }}
        />
      }
    >
      <View style={styles.body}>
        {/* Title & Subtitle matching Screen 17 */}
        <View style={styles.titleSection}>
          <Text variant="display" color={colors.text.primary} style={styles.heroTitle}>
            {heroTitle}
          </Text>
          <Text variant="bodyL" color={colors.text.secondary} style={styles.heroSubtitle}>
            {`To ${p.name}`}
          </Text>
        </View>

        {/* If waiting for operator, show waiting status card */}
        {isPending && (
          <Card style={styles.waitingCard}>
            <View style={styles.waitingHeader}>
              <Icon name="clock" size={16} color={colors.status.warning.fg} />
              <Text variant="captionStrong" color={colors.status.warning.fg}>
                UPI · Waiting for operator…
              </Text>
            </View>
            <Text variant="bodyS" color={colors.text.secondary} style={styles.waitingExplain}>
              {`A SolUPI operator is paying ${formatINR(currentTx.amountInr)} to ${p.name}. This usually takes a few minutes. We'll update here and in Activity when it's confirmed.`}
            </Text>
          </Card>
        )}

        {/* Card matching Screen 17 */}
        <View style={styles.card}>
          <View style={styles.row}>
            <Text variant="body" color={colors.text.secondary}>
              Status
            </Text>
            <Text variant="bodyMedium" color={statusColor} align="right" style={styles.value}>
              {statusLabel}
            </Text>
          </View>

          <View style={styles.row}>
            <Text variant="body" color={colors.text.secondary}>
              Paid with
            </Text>
            <Text variant="bodyMedium" color={colors.text.primary} align="right" style={styles.value}>
              {formatUSDC(currentTx.usdc)}
            </Text>
          </View>

          <View style={styles.row}>
            <Text variant="body" color={colors.text.secondary}>
              SolUPI fee (0.5%, min ₹1)
            </Text>
            <Text variant="bodyMedium" color={colors.text.primary} align="right" style={styles.value}>
              {formatINR(feeInr)}
            </Text>
          </View>

          <View style={styles.row}>
            <Text variant="body" color={colors.text.secondary}>
              UPI ID
            </Text>
            <Text
              variant="bodyMedium"
              color={colors.text.primary}
              align="right"
              numberOfLines={1}
              style={[styles.value, styles.upiValue]}
            >
              {p.upiId}
            </Text>
          </View>

          <View style={styles.row}>
            <Text variant="body" color={colors.text.secondary}>
              {isOperator ? 'UPI reference (UTR)' : 'UPI reference'}
            </Text>
            {isOperator && upiRef ? (
              <Touchable
                onPress={async () => {
                  await Clipboard.setStringAsync(upiRef);
                  toast.show('Copied');
                }}
                accessibilityRole="button"
                accessibilityLabel={`UTR ${upiRef}, double tap to copy`}
                style={styles.upiRefCol}
              >
                <Text variant="bodyMedium" color={colors.text.primary} align="right" style={styles.value} numberOfLines={1} ellipsizeMode="middle">
                  {upiRefDisplay}
                </Text>
                <Text variant="caption" color={colors.text.secondary} align="right">
                  Confirmed by operator
                </Text>
              </Touchable>
            ) : (
              <View style={styles.upiRefCol}>
                <Text variant="bodyMedium" color={colors.text.primary} align="right" style={styles.value} numberOfLines={1} ellipsizeMode="middle">
                  {upiRefDisplay}
                </Text>
                {upiRef ? (
                  <Text variant="caption" color={colors.text.secondary} align="right">
                    {isDemo ? 'Simulated (DEMO)' : 'Confirmed by operator'}
                  </Text>
                ) : null}
              </View>
            )}
          </View>

          {isOperator && currentTx.upiProofAvailable ? (
            <View style={styles.row}>
              <Text variant="body" color={colors.text.secondary}>
                Payment proof
              </Text>
              <Touchable
                onPress={() => setProofOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Payment proof screenshot, opens full screen"
              >
                <Image
                  source={{ uri: getPaymentProofUrl(currentTx.id) }}
                  style={styles.proofThumbnail}
                  contentFit="cover"
                />
              </Touchable>
            </View>
          ) : null}

          <View style={styles.row}>
            <Text variant="body" color={colors.text.secondary}>
              Solana transaction
            </Text>
            <Text variant="bodyMedium" color={colors.text.primary} align="right" style={styles.value}>
              {shortAddress(currentTx.signature)}
            </Text>
          </View>
        </View>

        {/* Bottom Button matching Screen 17 */}
        {currentTx.signature ? (
          <Touchable
            onPress={() => openExplorer(explorerTxUrl(currentTx.signature))}
            accessibilityRole="button"
            accessibilityLabel="View on Solana Explorer"
            style={styles.explorerButton}
          >
            <Text variant="button" color={colors.text.primary} style={styles.buttonText}>
              View on Solana Explorer
            </Text>
          </Touchable>
        ) : null}
      </View>
      {isOperator && currentTx.upiProofAvailable && (
        <ProofViewerModal
          visible={proofOpen}
          imageUrl={getPaymentProofUrl(currentTx.id)}
          onClose={() => setProofOpen(false)}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: space.xl,
    paddingTop: space.xs,
  },
  titleSection: {
    gap: space.xxs,
    marginTop: space.xs,
  },
  heroTitle: {
    fontFamily: fonts.semibold,
  },
  heroSubtitle: {
    fontFamily: fonts.regular,
  },
  waitingCard: {
    backgroundColor: colors.card,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: space.md,
    gap: space.xs,
  },
  waitingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  waitingExplain: {
    lineHeight: 20,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: space.lg,
    gap: space.md,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  // flexShrink + minWidth 0: lets a long reference shrink instead of running past the card edge.
  upiRefCol: {
    alignItems: 'flex-end',
    gap: 2,
    flexShrink: 1,
    minWidth: 0,
    marginLeft: space.md,
  },
  value: {
    fontFamily: fonts.medium,
  },
  upiValue: {
    maxWidth: 220,
  },
  proofThumbnail: {
    width: 64,
    height: 64,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    overflow: 'hidden',
  },
  explorerButton: {
    height: layout.buttonHeight,
    borderRadius: radius.pill,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: space.md,
  },
  buttonText: {
    fontFamily: fonts.semibold,
  },
});
