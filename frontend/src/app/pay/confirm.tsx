import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { cancelPayment, createPayment, type Payment } from '@/api/payments';
import { getGuard, getSgt, type GuardResult } from '@/api/market';
import { DEVNET_USDC_MINT, SOL_MINT } from '@/wallet/tokens';
import { Avatar, BottomSheet, Icon, Screen, SpendGuardRow, Text, Touchable } from '@/components';
import { Swap } from '@/components/motion/Swap';
import { formatDate } from '@/lib/dates';
import { calculateFeeInr, floorTokenAmount, formatINR, inrToUsdc, formatTokenAmount } from '@/lib/format';
import { resolvePartyVisual } from '@/lib/brands';
import { logger } from '@/lib/remoteLogger';
import { useAppState } from '@/state/AppState';
import { useTokens } from '@/wallet';
import { findTestToken } from '@/wallet/testTokens';
import { colors, fonts, layout, radius, space, tokenLogos } from '@/theme';

/** How long a quoted price stays valid on Confirm. After this the user must refresh before paying. */
const PRICE_LOCK_MS = 120_000;

/** 'USDC', 'SOL', or a devnet test-token mint → what the API calls it. */
const payKind = (token: string): 'USDC' | 'SOL' | 'SPL' => (token === 'USDC' || token === 'SOL' ? token : 'SPL');
const matchesToken = (p: Payment, token: string) =>
  (p.payToken ?? 'USDC') === payKind(token) && (payKind(token) !== 'SPL' || p.payMint === token);
const tokenDigits = (amount: number) => (amount >= 1000 ? 2 : amount >= 1 ? 4 : 6);
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export default function ConfirmScreen() {
  const params = useLocalSearchParams<{ token?: string }>();
  const { draft, draftParty, usdc, sol, rate, wallet, transactions, dispatch, balanceLoaded } = useAppState();

  const [loading, setLoading] = useState(false);
  // 'USDC', 'SOL' or a devnet test-token mint.
  const [token, setToken] = useState<string>(params.token ?? 'USDC');
  const testToken = findTestToken(token);
  const symbol = testToken?.symbol ?? token;
  // When each quote reached this screen, keyed by payment ID: the price lock counts from here.
  const [quotedAt, setQuotedAt] = useState<Record<string, number>>({});
  const [now, setNow] = useState(() => Date.now());
  // Keyed by the request it answers, so a stale answer never shows and "checking" needs no extra state.
  const [guardAnswer, setGuardAnswer] = useState<{ key: string; result: GuardResult | null } | null>(null);
  const [hasSgt, setHasSgt] = useState(false);
  // SKR is the Seeker token: the desk charges it no swap fee.
  const isSkr = testToken?.symbol === 'SKR';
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

  // Test tokens: the server's locked base units once quoted; a live-price estimate before that.
  const heldTest = testToken ? tokens.find((t) => t.mint === testToken.mint) : undefined;
  const splCharged =
    payment?.payTokenAmount && testToken && payment.payMint === testToken.mint
      ? Number(payment.payTokenAmount) / 10 ** testToken.decimals
      : heldTest?.inrPrice
        ? ((inrAmount + feeInr) / heldTest.inrPrice) * (isSkr ? 1 : 1.005)
        : 0;
  const splRate = splCharged > 0 ? (inrAmount + feeInr) / splCharged : 0;

  // SOL: exact to 6 places (rounding to 4 showed 0.0013 here but 0.0012 on later screens for 0.001257).
  const totalTokenAmount =
    token === 'USDC' ? usdcCharged.toFixed(2) : token === 'SOL' ? formatTokenAmount(solCharged, 6) : formatTokenAmount(splCharged, tokenDigits(splCharged));

  // Price lock: a quote is good for PRICE_LOCK_MS from when it arrived; then the button refreshes it.
  const quoted = payment && matchesToken(payment, token) ? payment : null;
  const lockStart = quoted ? (quotedAt[quoted.paymentId] ?? Date.parse(quoted.createdAt)) : 0;
  const secondsLeft = quoted ? Math.max(0, Math.ceil((lockStart + PRICE_LOCK_MS - now) / 1000)) : 0;
  const quoteExpired = Boolean(quoted) && secondsLeft === 0;

  useEffect(() => {
    if (!quoted) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [quoted]);

  // Spend Guard: CoinGecko's verdict for the token being spent, sized to this payment.
  const guardMint = token === 'USDC' ? DEVNET_USDC_MINT : token === 'SOL' ? SOL_MINT : token;
  const paymentUsd = Math.round(usdcCharged * 100) / 100;
  const guardKey = `${guardMint}:${paymentUsd}`;
  useEffect(() => {
    let live = true;
    getGuard(guardMint, paymentUsd)
      .then((g) => live && setGuardAnswer({ key: guardKey, result: g }))
      .catch(() => live && setGuardAnswer({ key: guardKey, result: null }));
    return () => {
      live = false;
    };
  }, [guardMint, paymentUsd, guardKey]);
  const guardLoading = guardAnswer?.key !== guardKey;
  const guard = guardLoading ? null : (guardAnswer?.result ?? null);
  const blocked = guard?.level === 'red';

  // Not enough of the chosen token: the transfer would fail on-chain, so say it before signing and offer the picker.
  const heldAmount = token === 'USDC' ? usdc : token === 'SOL' ? sol : (heldTest?.amount ?? 0);
  const neededAmount = token === 'USDC' ? usdcCharged : token === 'SOL' ? solCharged : splCharged;
  const notEnough = balanceLoaded && neededAmount > 0 && heldAmount < neededAmount;

  // Seeker badge: only shown when the wallet holds a Seeker Genesis Token. A failed check shows nothing.
  useEffect(() => {
    if (!wallet.address) return;
    let live = true;
    getSgt(wallet.address)
      .then((r) => live && setHasSgt(r.hasSgt))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [wallet.address]);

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
    if (draft.payment && matchesToken(draft.payment, token)) return;
    if (creatingRef.current) return;
    creatingRef.current = true;
    setLoading(true);

    const walletAddress = wallet.address || '11111111111111111111111111111111';
    createPayment({
      merchantName: draftParty.name,
      merchantUpi: draftParty.upiId,
      inrAmount: draft.amountInr,
      walletAddress,
      payToken: payKind(token),
      payMint: payKind(token) === 'SPL' ? token : undefined,
    })
      .then((p) => {
        if (mounted) {
          // A light tick when the price locks, so the countdown starting is felt, not just seen.
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          setQuotedAt((m) => ({ ...m, [p.paymentId]: Date.now() }));
          setNow(Date.now());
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
    if (blocked || notEnough) {
      setPayWithSheetOpen(true);
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

    let p = draft.payment;
    // Never let anyone sign an expired price: an expired quote is replaced, and the user sees the new one first.
    if (p && matchesToken(p, token) && quoteExpired) {
      cancelPayment(p.paymentId).catch(() => {});
      p = null;
      setLoading(true);
      try {
        const fresh = await createPayment({
          merchantName: draftParty.name,
          merchantUpi: draftParty.upiId,
          inrAmount: draft.amountInr,
          walletAddress: wallet.address || '11111111111111111111111111111111',
          payToken: payKind(token),
          payMint: payKind(token) === 'SPL' ? token : undefined,
        });
        setQuotedAt((m) => ({ ...m, [fresh.paymentId]: Date.now() }));
        setNow(Date.now());
        dispatch({ type: 'setPayment', payment: fresh });
      } catch (err) {
        logger.error('Confirm', 'Refreshing the price failed', { error: String(err) });
      } finally {
        setLoading(false);
      }
      return;
    }
    if (!p || !matchesToken(p, token)) {
      setLoading(true);
      try {
        const walletAddress = wallet.address || '11111111111111111111111111111111';
        p = await createPayment({
          merchantName: draftParty.name,
          merchantUpi: draftParty.upiId,
          inrAmount: draft.amountInr,
          walletAddress,
          payToken: payKind(token),
          payMint: payKind(token) === 'SPL' ? token : undefined,
        });
        setQuotedAt((m) => ({ ...m, [p!.paymentId]: Date.now() }));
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
      payMint: p.payMint,
      payTokenAmount: p.payTokenAmount,
    });
    router.push('/pay/processing');
  };

  const bankOrProvider = draftParty.bankName || draftParty.providerName;
  const testHoldings = tokens.filter((t) => t.testLabel && t.amount > 0);
  const fromBalance =
    token === 'USDC'
      ? floorTokenAmount(usdc, 2)
      : token === 'SOL'
        ? floorTokenAmount(sol, 4)
        : formatTokenAmount(heldTest?.amount ?? 0, tokenDigits(heldTest?.amount ?? 0));
  const fromLogo = token === 'USDC' ? tokenLogos.usdc : token === 'SOL' ? tokenLogos.sol : (heldTest?.logo ?? null);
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
            accessibilityLabel={
              blocked
                ? `Spend Guard blocked ${symbol}. Pick another token`
                : notEnough
                  ? `Not enough ${symbol}. Pick another token`
                  : quoteExpired ? 'Price expired. Refresh price' : `Pay ${totalTokenAmount} ${symbol}`
            }
            style={[styles.payButton, (loading || blocked || notEnough) && styles.payButtonDisabled]}
          >
            <Text variant="button" color={colors.action.onPrimary} style={styles.payButtonText}>
              {blocked || notEnough ? 'Pick another token' : loading ? 'Preparing quote...' : quoteExpired ? 'Refresh price' : `Pay ${totalTokenAmount} ${symbol}`}
            </Text>
          </Touchable>

          {notEnough ? (
            <Text variant="captionMedium" color={colors.status.warning.fg} align="center" accessibilityLiveRegion="polite">
              {`You have ${fromBalance} ${symbol}. This payment needs ${totalTokenAmount}.`}
            </Text>
          ) : quoted ? (
            <Text
              variant="captionMedium"
              color={quoteExpired ? colors.status.warning.fg : colors.text.secondary}
              align="center"
              accessibilityLiveRegion="polite"
            >
              {quoteExpired ? 'Price expired. Refresh to see the current price.' : `Price locked · ${mmss(secondsLeft)}`}
            </Text>
          ) : null}

          {testToken && heldTest?.inrPrice && splCharged > 0 ? (
            <Text variant="captionMedium" color={colors.text.secondary} align="center">
              {`≈ ${formatINR(splCharged * heldTest.inrPrice)} worth of test ${symbol}, incl. all fees`}
            </Text>
          ) : null}

          {token === 'SOL' ? (
            <Text variant="captionMedium" color={colors.text.secondary} align="center">
              {/* What the SOL you send is worth at the live price: includes the cent round-up and the 0.5% swap fee. */}
              {liveSolInr > 0 && solCharged > 0 ? `≈ ${formatINR(solCharged * liveSolInr)} worth of SOL, incl. all fees` : 'Includes all fees'}
            </Text>
          ) : null}

          <Text variant="caption" color={colors.text.secondary} align="center" style={styles.footnote}>
            {token === 'USDC'
              ? 'Your USDC is sent on Solana, then the shop is paid in rupees over UPI.'
              : `Your ${symbol} is swapped to USDC on Solana, then the shop is paid in rupees over UPI.`}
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
        {hasSgt ? (
          <View style={styles.seekerBadge} accessibilityRole="text" accessibilityLabel="Seeker owner">
            <Text variant="micro" color={colors.text.primary}>
              Seeker
            </Text>
          </View>
        ) : null}
      </View>

      {/* From Row */}
      <Touchable
        onPress={() => setPayWithSheetOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`From: ${symbol}, ${fromBalance} ${symbol}${testToken ? ', devnet test token' : ''}. Tap to change token.`}
        style={styles.fromRow}
      >
        <View style={styles.fromLeft}>
          <Text variant="body" color={colors.text.secondary}>
            From:{' '}
          </Text>
          {fromLogo ? <Image source={fromLogo} style={styles.tokenIcon} /> : null}
          <Text variant="bodyMedium" color={colors.text.primary} style={styles.tokenText}>
            {`${fromBalance} ${symbol}${testToken ? ' (test)' : ''}`}
          </Text>
        </View>
        <Icon name="chevronDown" size={20} color={colors.text.secondary} />
      </Touchable>

      <SpendGuardRow guard={guard} loading={guardLoading} />

      {isSkr ? (
        <Text variant="captionMedium" color={colors.status.success.fg} style={styles.perk}>
          Seeker perk: 0% fee with SKR
        </Text>
      ) : null}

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
          <Swap swapKey={`${token}:${totalTokenAmount}`} kind="digit">
            <Text variant="bodyMedium" color={colors.text.primary}>
              {`${totalTokenAmount} ${symbol}`}
            </Text>
          </Swap>
        </View>

        <View style={styles.breakdownRow}>
          <Text variant="body" color={colors.text.secondary}>
            {token === 'USDC' ? 'Rate' : 'Effective rate'}
          </Text>
          <Text variant="bodyMedium" color={colors.text.primary}>
            {token === 'USDC'
              ? `1 USDC = ₹${effectiveRate.toFixed(2)}`
              : token === 'SOL'
                ? solRate > 0 ? `1 SOL = ₹${solRate.toLocaleString('en-IN', { maximumFractionDigits: 0 })}` : '—'
                : splRate > 0 ? `1 ${symbol} = ₹${splRate.toLocaleString('en-IN', { maximumSignificantDigits: 4 })}` : '—'}
          </Text>
        </View>

        {token !== 'USDC' && (
          <View style={styles.breakdownRow}>
            <Text variant="body" color={colors.text.secondary}>
              Swap
            </Text>
            <Text variant="bodyMedium" color={colors.text.primary}>
              {token === 'SOL' ? 'SOL to USDC, via Jupiter price' : `Test ${symbol} to USDC`}
            </Text>
          </View>
        )}

        {testToken ? (
          <Text variant="caption" color={colors.text.secondary}>
            {`Price data by CoinGecko · ${testToken.label}`}
          </Text>
        ) : null}

        <View style={styles.breakdownRow}>
          <Text variant="body" color={colors.text.secondary}>
            SolUPI fee (0.5%, min ₹1)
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
            {token === 'USDC' ? '~0.000005 SOL' : '~0.00001 SOL'}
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

          {testHoldings.map((t) => {
            const needInr = inrAmount + feeInr;
            const short = t.inrValue !== undefined && t.inrValue < needInr * 1.005;
            const selected = token === t.mint;
            return (
              <Touchable
                key={t.mint}
                disabled={short}
                onPress={() => {
                  setToken(t.mint);
                  setPayWithSheetOpen(false);
                }}
                accessibilityRole="button"
                accessibilityState={{ disabled: short, selected }}
                accessibilityLabel={`${t.symbol}, ${t.testLabel}, ${formatTokenAmount(t.amount, tokenDigits(t.amount))} ${t.symbol}${
                  t.inrValue !== undefined ? `, worth ${formatINR(t.inrValue)}` : ''
                }${short ? ', not enough' : ''}`}
                style={[styles.tokenOption, selected && styles.tokenOptionSelected, short && styles.tokenOptionDisabled]}
              >
                {t.logo ? <Image source={t.logo} style={styles.sheetTokenLogo} /> : <Avatar size={32} initials={t.symbol.slice(0, 2)} />}
                <View style={styles.tokenMeta}>
                  <Text variant="bodySemibold" color={colors.text.primary}>
                    {`${t.symbol} (test)`}
                  </Text>
                  <Text variant="caption" color={colors.text.secondary} numberOfLines={1}>
                    {`${formatTokenAmount(t.amount, tokenDigits(t.amount))} ${t.symbol}${t.inrValue !== undefined ? ` · ${formatINR(t.inrValue)}` : ''}`}
                  </Text>
                  <Text variant="caption" color={short ? colors.status.warning.fg : colors.text.secondary} numberOfLines={1}>
                    {short ? 'Not enough' : t.testLabel}
                  </Text>
                </View>
                {selected && <Icon name="check" size={20} color={colors.action.primary} />}
              </Touchable>
            );
          })}

          {testHoldings.length > 0 ? (
            <Text variant="caption" color={colors.text.secondary} align="center">
              Price data by CoinGecko
            </Text>
          ) : null}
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
  perk: {
    paddingHorizontal: space.lg,
  },
  seekerBadge: {
    marginLeft: 'auto',
    paddingHorizontal: space.xs,
    paddingVertical: space.xxs,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  tokenOptionDisabled: {
    backgroundColor: colors.bg,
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
