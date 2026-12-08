import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { createPayment } from '@/api/payments';
import { Avatar, BottomSheet, Icon, Screen, Text, Touchable } from '@/components';
import { formatDate } from '@/lib/dates';
import { calculateFeeInr, floorTokenAmount, formatINR, inrToUsdc, formatTokenAmount } from '@/lib/format';
import { resolvePartyVisual } from '@/lib/brands';
import { logger } from '@/lib/remoteLogger';
import { useAppState } from '@/state/AppState';
import { useTokens } from '@/wallet';
import { colors, fonts, layout, radius, space, tokenLogos } from '@/theme';

export default function ConfirmScreen() {
  const params = useLocalSearchParams<{ token?: string }>();
  const { draft, draftParty, usdc, sol, rate, wallet, transactions, dispatch } = useAppState();

  const [loading, setLoading] = useState(false);
  const [token, setToken] = useState<'USDC' | 'SOL'>((params.token as 'USDC' | 'SOL') ?? 'USDC');
  const [payWithSheetOpen, setPayWithSheetOpen] = useState(false);
  const creatingRef = useRef(false);

  const inrAmount = draft?.amountInr ?? 0;
  const payment = draft?.payment ?? null;
  const feeInr = payment?.feeInr ?? calculateFeeInr(inrAmount);
  // Never a made-up fallback rate: 0 means unknown, and the screen waits for the server quote.
  const effectiveRate = payment?.exchangeRate ?? rate;
  const usdcCharged = payment?.usdcAmount ?? inrToUsdc(inrAmount, effectiveRate);

  // SOL: the server quote is the truth. Before it arrives, estimate from the live price (useTokens), never a constant.
  const { tokens } = useTokens();
  const liveSolInr = tokens.find((t) => t.symbol === 'SOL')?.inrPrice ?? 0;
  const solCharged = payment?.solAmount
    ? Number(payment.solAmount) / 1e9
    : liveSolInr > 0
      ? Math.ceil(((inrAmount + feeInr) / liveSolInr) * 1.005 * 1e4) / 1e4
      : 0;
  // ₹ per SOL actually charged (includes the swap fee) once quoted; the live price before that.
  const solRate = payment?.solAmount && solCharged > 0 ? (inrAmount + feeInr) / solCharged : liveSolInr;

  // SOL: exact to 6 places (rounding to 4 showed 0.0013 here but 0.0012 on later screens for 0.001257).
  const totalTokenAmount = token === 'USDC' ? usdcCharged.toFixed(2) : formatTokenAmount(solCharged, 6);

  // Past payment hint from history for the selected payee
  const pastTx = useMemo(() => {
    if (!draftParty) return undefined;
    return transactions.find(
      (t) =>
        t.status === 'completed' &&
        (t.partyId === draftParty.upiId ||
          t.merchantName === draftParty.name ||
          (draftParty.id && t.partyId === draftParty.id)),
    );
  }, [transactions, draftParty]);

  const pastPaymentText = pastTx
    ? `${formatINR(pastTx.amountInr)} paid on ${formatDate(pastTx.at)}`
    : null;

  // Create payment on mount or when token changes
  useEffect(() => {
    let mounted = true;
    if (!draft || !draftParty || !draft.amountInr) return;
    if (draft.payment && (draft.payment.payToken ?? 'USDC') === token) return;
    if (creatingRef.current) return;
    creatingRef.current = true;
    setLoading(true);

    const walletAddress = wallet.address || '11111111111111111111111111111111';
    createPayment({
      merchantName: draftParty.name,
      merchantUpi: draftParty.upiId,
      inrAmount: draft.amountInr,
      walletAddress,
      payToken: token,
    })
      .then((p) => {
        if (mounted) {
          dispatch({ type: 'setPayment', payment: p });
        }
      })
      .catch((err) => {
        logger.warn('Confirm', 'createPayment on mount failed, will retry on pay', { error: String(err) });
      })
      .finally(() => {
        if (mounted) setLoading(false);
        creatingRef.current = false;
      });

    return () => {
      mounted = false;
    };
  }, [draft, draftParty, wallet.address, dispatch, token]);

  // Guard: if no draft or no amount, return to /pay/to
  if (!draft || !draftParty || !draft.amountInr) {
    return <Redirect href="/pay/to" />;
  }

  const handlePay = async () => {
    if (!draft || !draftParty || !draft.amountInr) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

    let p = draft.payment;
    if (!p || (p.payToken ?? 'USDC') !== token) {
      setLoading(true);
      try {
        const walletAddress = wallet.address || '11111111111111111111111111111111';
        p = await createPayment({
          merchantName: draftParty.name,
          merchantUpi: draftParty.upiId,
          inrAmount: draft.amountInr,
          walletAddress,
          payToken: token,
        });
        dispatch({ type: 'setPayment', payment: p });
      } catch (err) {
        setLoading(false);
        logger.error('Confirm', 'createPayment on pay tap failed', { error: String(err) });
        return;
      }
      setLoading(false);
    }

    logger.action('Confirm', 'Tapped Pay', {
      merchant: draftParty.name,
      inr: p.inrAmount,
      usdc: p.usdcAmount,
      payToken: p.payToken,
      solAmount: p.solAmount,
    });
    router.push('/pay/processing');
  };

  const bankOrProvider = draftParty.bankName || draftParty.providerName;
  const vpaSub = bankOrProvider ? `${draftParty.upiId}, ${bankOrProvider}` : draftParty.upiId;

  return (
    <Screen
      edges={['top', 'bottom']}
      scroll
      contentStyle={styles.screenContent}
      padded={false}
      footer={
        <View style={styles.actionSection}>
          <Touchable
            onPress={handlePay}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel={`Pay ${totalTokenAmount} ${token}`}
            style={[styles.payButton, loading && styles.payButtonDisabled]}
          >
            <Text variant="button" color={colors.action.onPrimary} style={styles.payButtonText}>
              {loading ? 'Preparing quote...' : `Pay ${totalTokenAmount} ${token}`}
            </Text>
          </Touchable>

          {token === 'SOL' ? (
            <Text variant="captionMedium" color={colors.text.secondary} align="center">
              {/* What the SOL you send is worth at the live price: includes the cent round-up and the 0.5% swap fee. */}
              {liveSolInr > 0 && solCharged > 0 ? `≈ ${formatINR(solCharged * liveSolInr)} worth of SOL, incl. all fees` : 'Includes all fees'}
            </Text>
          ) : null}

          <Text variant="caption" color={colors.text.secondary} align="center" style={styles.footnote}>
            {token === 'USDC'
              ? 'Your USDC is sent on Solana, then the shop is paid in rupees over UPI.'
              : 'Your SOL is swapped to USDC on Solana, then the shop is paid in rupees over UPI.'}
          </Text>
        </View>
      }
    >
      {/* Header */}
      <View style={styles.header}>
        <Touchable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back to edit payee"
          style={styles.backButton}
        >
          <Icon name="back" size={24} color={colors.text.primary} />
        </Touchable>
        <Text variant="title" color={colors.text.primary} style={styles.headerTitle}>
          {`Pay ₹${inrAmount}`}
        </Text>
      </View>

      {/* From Row */}
      <Touchable
        onPress={() => setPayWithSheetOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`From: ${token}, ${token === 'USDC' ? floorTokenAmount(usdc, 2) : floorTokenAmount(sol, 4)} ${token}. Tap to change token.`}
        style={styles.fromRow}
      >
        <View style={styles.fromLeft}>
          <Text variant="body" color={colors.text.secondary}>
            From:{' '}
          </Text>
          <Image
            source={token === 'USDC' ? tokenLogos.usdc : tokenLogos.sol}
            style={styles.tokenIcon}
          />
          <Text variant="bodyMedium" color={colors.text.primary} style={styles.tokenText}>
            {`${token === 'USDC' ? floorTokenAmount(usdc, 2) : floorTokenAmount(sol, 4)} ${token}`}
          </Text>
        </View>
        <Icon name="chevronDown" size={20} color={colors.text.secondary} />
      </Touchable>

      {/* To Row */}
      <View style={styles.toRow}>
        <View style={styles.toLeft}>
          <Text variant="body" color={colors.text.secondary}>
            To:{' '}
          </Text>
          <Text variant="body" color={colors.text.primary} numberOfLines={1} style={styles.toText}>
            {draftParty.upiId}
          </Text>
        </View>
        <Touchable
          onPress={() => {
            dispatch({ type: 'clearPayee' });
            router.replace({
              pathname: '/pay/to',
              params: { amount: draft.amountInr.toString(), token, clearUpi: 'true' },
            });
          }}
          accessibilityRole="button"
          accessibilityLabel="Clear UPI payee"
          style={styles.toClearButton}
        >
          <Icon name="close" size={20} color={colors.text.secondary} />
        </Touchable>
      </View>

      {/* Selected Payee Band */}
      <View style={styles.selectedPayeeBand}>
        <Text variant="captionMedium" color={colors.text.secondary} style={styles.bandLabel}>
          Selected payee
        </Text>
      </View>

      {/* Selected Payee Row */}
      <View style={styles.payeeRow}>
        <Avatar
          size={48}
          visual={resolvePartyVisual(draftParty.upiId, draftParty.name)}
        />
        <View style={styles.payeeMeta}>
          <Text variant="section" color={colors.text.primary} numberOfLines={1}>
            {draftParty.name}
          </Text>
          <Text variant="caption" color={colors.text.secondary} numberOfLines={1}>
            {vpaSub}
          </Text>
          {pastPaymentText ? (
            <Text variant="caption" color={colors.status.success.fg}>
              {pastPaymentText}
            </Text>
          ) : null}
        </View>
      </View>

      {/* Breakdown Card */}
      <View style={styles.breakdownCard}>
        <View style={styles.breakdownRow}>
          <Text variant="body" color={colors.text.secondary}>
            You pay
          </Text>
          <Text variant="bodyMedium" color={colors.text.primary}>
            {`${totalTokenAmount} ${token}`}
          </Text>
        </View>

        <View style={styles.breakdownRow}>
          <Text variant="body" color={colors.text.secondary}>
            {token === 'USDC' ? 'Rate' : 'Effective rate'}
          </Text>
          <Text variant="bodyMedium" color={colors.text.primary}>
            {token === 'USDC'
              ? `1 USDC = ₹${effectiveRate.toFixed(2)}`
              : solRate > 0 ? `1 SOL = ₹${solRate.toLocaleString('en-IN', { maximumFractionDigits: 0 })}` : '—'}
          </Text>
        </View>

        {token !== 'USDC' && (
          <View style={styles.breakdownRow}>
            <Text variant="body" color={colors.text.secondary}>
              Swap
            </Text>
            <Text variant="bodyMedium" color={colors.text.primary}>
              SOL to USDC, via Jupiter price
            </Text>
          </View>
        )}

        <View style={styles.breakdownRow}>
          <Text variant="body" color={colors.text.secondary}>
            SolUPI fee (0.5%)
          </Text>
          <Text variant="bodyMedium" color={colors.text.primary}>
            {`₹${feeInr.toFixed(2)}`}
          </Text>
        </View>

        <View style={styles.breakdownRow}>
          <Text variant="body" color={colors.text.secondary}>
            Network fee
          </Text>
          <Text variant="bodyMedium" color={colors.text.primary}>
            {token === 'SOL' ? '~0.00001 SOL' : '~0.000005 SOL'}
          </Text>
        </View>

        <View style={styles.breakdownRow}>
          <Text variant="body" color={colors.text.secondary}>
            Shop receives
          </Text>
          <Text variant="bodyMedium" color={colors.text.primary}>
            {`₹${inrAmount} over UPI`}
          </Text>
        </View>
      </View>

      {/* Pay With Sheet */}
      <BottomSheet
        visible={payWithSheetOpen}
        onClose={() => setPayWithSheetOpen(false)}
        title="Pay with"
      >
        <View style={styles.sheetContent}>
          <Touchable
            onPress={() => {
              setToken('USDC');
              setPayWithSheetOpen(false);
            }}
            accessibilityRole="button"
            accessibilityLabel={`USD Coin, ${floorTokenAmount(usdc, 2)} USDC`}
            style={[styles.tokenOption, token === 'USDC' && styles.tokenOptionSelected]}
          >
            <Image source={tokenLogos.usdc} style={styles.sheetTokenLogo} />
            <View style={styles.tokenMeta}>
              <Text variant="bodySemibold" color={colors.text.primary}>
                USD Coin
              </Text>
              <Text variant="caption" color={colors.text.secondary}>
                {`${floorTokenAmount(usdc, 2)} USDC`}
              </Text>
            </View>
            {token === 'USDC' && <Icon name="check" size={20} color={colors.action.primary} />}
          </Touchable>

          <Touchable
            onPress={() => {
              setToken('SOL');
              setPayWithSheetOpen(false);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Solana, ${floorTokenAmount(sol, 4)} SOL`}
            style={[styles.tokenOption, token === 'SOL' && styles.tokenOptionSelected]}
          >
            <Image source={tokenLogos.sol} style={styles.sheetTokenLogo} />
            <View style={styles.tokenMeta}>
              <Text variant="bodySemibold" color={colors.text.primary}>
                Solana
              </Text>
              <Text variant="caption" color={colors.text.secondary}>
                {`${floorTokenAmount(sol, 4)} SOL`}
              </Text>
            </View>
            {token === 'SOL' && <Icon name="check" size={20} color={colors.action.primary} />}
          </Touchable>
        </View>
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screenContent: {
    paddingTop: space.xs,
    paddingBottom: space.xl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: layout.headerHeight,
    paddingHorizontal: space.lg,
  },
  backButton: {
    width: layout.touch,
    height: layout.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: fonts.semibold,
  },
  fromRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    marginTop: space.xs,
  },
  fromLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tokenIcon: {
    width: 20,
    height: 20,
    borderRadius: 10,
    marginRight: space.xs,
  },
  tokenText: {
    fontFamily: fonts.medium,
  },
  toRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  toLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
  },
  toText: {
    flex: 1,
  },
  toClearButton: {
    width: layout.touch,
    height: layout.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedPayeeBand: {
    backgroundColor: colors.band,
    paddingHorizontal: space.lg,
    paddingVertical: 10,
    marginTop: space.xs,
  },
  bandLabel: {
    fontFamily: fonts.medium,
  },
  payeeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    gap: space.md,
  },
  avatarWrap: {
    position: 'relative',
    width: 48,
    height: 48,
  },
  avatarDisc: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontFamily: fonts.medium,
  },
  avatarBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payeeMeta: {
    flex: 1,
    gap: 2,
  },
  breakdownCard: {
    backgroundColor: colors.card,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    marginHorizontal: space.lg,
    marginTop: space.sm,
    padding: space.md,
    gap: space.md,
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  actionSection: {
    gap: space.sm,
    width: '100%',
  },
  payButton: {
    backgroundColor: colors.action.primary,
    height: layout.buttonHeight,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payButtonDisabled: {
    backgroundColor: colors.disabled,
  },
  payButtonText: {
    fontFamily: fonts.semibold,
  },
  footnote: {
    paddingHorizontal: space.md,
    lineHeight: 18,
  },
  sheetContent: {
    gap: space.xs,
    paddingBottom: space.lg,
  },
  tokenOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: space.md,
    borderRadius: radius.row,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: space.md,
  },
  tokenOptionSelected: {
    borderColor: colors.action.primary,
    backgroundColor: colors.raised,
  },
  sheetTokenLogo: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  tokenMeta: {
    flex: 1,
    gap: 2,
  },
});
