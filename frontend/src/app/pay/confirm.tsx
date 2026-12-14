import { useEffect, useRef, useState } from 'react';
import { useCommitEffect } from '@/lib/useCommitEffect';
import { Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { cancelPayment, createPayment, type Payment } from '@/api/payments';
import { getGuard, type GuardResult } from '@/api/market';
import { DEVNET_USDC_MINT, SOL_MINT } from '@/wallet/tokens';
import { Avatar, BottomSheet, Button, Card, Divider, Icon, Screen, SpendGuardRow, Text, Touchable } from '@/components';
import { Swap } from '@/components/motion/Swap';
import { calculateFeeInr, floorTokenAmount, formatINR, formatRate, inrToUsdc, formatTokenAmount, tokenDisplayDigits } from '@/lib/format';
import { resolvePartyVisual } from '@/lib/brands';
import { logger } from '@/lib/remoteLogger';
import { useAppState } from '@/state/AppState';
import { useSeeker, useTokens } from '@/wallet';
import { findTestToken } from '@/wallet/testTokens';
import { colors, layout, radius, space, tokenLogos } from '@/theme';

/** How long a quoted price stays valid on Confirm. After this the user must refresh before paying. */
const PRICE_LOCK_MS = 120_000;

/** 'USDC', 'SOL', or a devnet test-token mint → what the API calls it. */
const payKind = (token: string): 'USDC' | 'SOL' | 'SPL' => (token === 'USDC' || token === 'SOL' ? token : 'SPL');
const matchesToken = (p: Payment, token: string) =>
  (p.payToken ?? 'USDC') === payKind(token) && (payKind(token) !== 'SPL' || p.payMint === token);
const tokenDigits = tokenDisplayDigits;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** A token's logo, or its initials when it has none: the same mark wherever the token appears. */
function TokenMark({ logo, symbol, size }: { logo: ImageSourcePropType | null; symbol: string; size: number }) {
  return logo ? (
    <Image source={logo} style={{ width: size, height: size, borderRadius: radius.pill }} accessibilityIgnoresInvertColors />
  ) : (
    <Avatar size={size} initials={symbol.slice(0, 2)} />
  );
}

export default function ConfirmScreen() {
  const params = useLocalSearchParams<{ token?: string }>();
  const { draft, draftParty, usdc, sol, rate, wallet, dispatch, balanceLoaded } = useAppState();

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
  // Seeker perks, both decided by the server: SKR (the Seeker token) pays no swap fee, and neither does
  // any token from a wallet holding a Seeker Genesis Token. hasSgt is null while unknown.
  const seeker = useSeeker(wallet.address);
  const hasSgt = seeker.hasSgt === true;
  const isSkr = testToken?.symbol === 'SKR';
  const feeFree = isSkr || hasSgt;
  const [payWithSheetOpen, setPayWithSheetOpen] = useState(false);
  // Chain detail (rate, route, network fee) is folded away: rupees and the token total come first.
  const [detailsOpen, setDetailsOpen] = useState(false);
  const creatingRef = useRef(false);

  const inrAmount = draft?.amountInr ?? 0;
  const payment = draft?.payment ?? null;
  // The server waives the ₹ fee for SKR and Seeker owners on swapped payments; mirror it before the quote.
  const feeInr = payment?.feeInr ?? (feeFree && token !== 'USDC' ? 0 : calculateFeeInr(inrAmount));
  // Never a made-up fallback rate: 0 means unknown, and the screen waits for the server quote.
  const effectiveRate = payment?.exchangeRate ?? rate;
  const usdcCharged = payment?.usdcAmount ?? inrToUsdc(inrAmount, effectiveRate);

  // SOL: the server quote is the truth. Before it arrives, estimate from the live price (useTokens), never a constant.
  const { tokens } = useTokens();
  const liveSolInr = tokens.find((t) => t.symbol === 'SOL')?.inrPrice ?? 0;
  const solCharged = payment?.solAmount
    ? Number(payment.solAmount) / 1e9
    : liveSolInr > 0
      ? Math.ceil(((inrAmount + feeInr) / liveSolInr) * (hasSgt ? 1 : 1.005) * 1e4) / 1e4
      : 0;
  // ₹ per SOL actually charged (includes the swap fee) once quoted; the live price before that.
  const solRate = payment?.solAmount && solCharged > 0 ? (inrAmount + feeInr) / solCharged : liveSolInr;

  // Test tokens: the server's locked base units once quoted; a live-price estimate before that.
  const heldTest = testToken ? tokens.find((t) => t.mint === testToken.mint) : undefined;
  const splCharged =
    payment?.payTokenAmount && testToken && payment.payMint === testToken.mint
      ? Number(payment.payTokenAmount) / 10 ** testToken.decimals
      : heldTest?.inrPrice
        ? ((inrAmount + feeInr) / heldTest.inrPrice) * (feeFree ? 1 : 1.005)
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
  useCommitEffect(() => {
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


  // Create the payment (the server quote) on mount and when the token changes.
  // The answer belongs to the screen, not to one effect run: an effect re-run while the request is in flight
  // used to throw the answer away, and creatingRef then blocked a new request, so the button waited forever.
  const aliveRef = useRef(true);
  useCommitEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);
  const tokenRef = useRef(token);
  useEffect(() => {
    tokenRef.current = token;
  }, [token]);
  // Bumped when an answer arrives for a token the user has since left, so the current token gets its own request.
  const [staleAnswers, setStaleAnswers] = useState(0);
  const hasQuote = Boolean(draft?.payment && matchesToken(draft.payment, token));
  useCommitEffect(() => {
    if (!draft || !draftParty || !draft.amountInr || hasQuote) return;
    if (creatingRef.current) return;
    creatingRef.current = true;
    setLoading(true);
    const requested = token;

    const walletAddress = wallet.address || '11111111111111111111111111111111';
    createPayment({
      merchantName: draftParty.name,
      merchantUpi: draftParty.upiId,
      inrAmount: draft.amountInr,
      walletAddress,
      payToken: payKind(requested),
      payMint: payKind(requested) === 'SPL' ? requested : undefined,
    })
      .then((p) => {
        if (!aliveRef.current) return;
        if (tokenRef.current !== requested) {
          cancelPayment(p.paymentId).catch(() => {});
          setStaleAnswers((n) => n + 1);
          return;
        }
        // A light tick when the price locks, so the countdown starting is felt, not just seen.
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        setQuotedAt((m) => ({ ...m, [p.paymentId]: Date.now() }));
        setNow(Date.now());
        dispatch({ type: 'setPayment', payment: p });
      })
      .catch((err) => {
        logger.warn('Confirm', 'createPayment on mount failed, will retry on pay', { error: String(err) });
      })
      .finally(() => {
        creatingRef.current = false;
        if (aliveRef.current) setLoading(false);
      });
  }, [draft, draftParty, wallet.address, dispatch, token, hasQuote, staleAnswers]);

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
  const vpaSub = bankOrProvider ? `${draftParty.upiId} · ${bankOrProvider}` : draftParty.upiId;
  // What the tokens you send are worth in rupees, fees included: the one total a payer checks.
  const totalInr =
    token === 'USDC'
      ? inrAmount + feeInr
      : token === 'SOL'
        ? (liveSolInr > 0 && solCharged > 0 ? solCharged * liveSolInr : 0)
        : (heldTest?.inrPrice && splCharged > 0 ? splCharged * heldTest.inrPrice : 0);
  const payLabel = blocked || notEnough ? 'Pick another token' : loading ? 'Preparing quote…' : quoteExpired ? 'Refresh price' : 'Confirm payment';

  return (
    <Screen
      edges={['top', 'bottom']}
      scroll
      contentStyle={styles.screenContent}
      padded={false}
      footer={
        <View style={styles.actionSection}>
          <Button
            label={payLabel}
            commit
            onPress={handlePay}
            // "Pick another token" is an action that needs no quote, so it works while one loads; Pay waits for the quote.
            disabled={loading && !(blocked || notEnough)}
            accessibilityLabel={
              blocked
                ? `Spend Guard blocked ${symbol}. Pick another token`
                : notEnough
                  ? `Not enough ${symbol}. Pick another token`
                  : quoteExpired
                    ? 'Price expired. Refresh price'
                    : `Confirm payment of ${formatINR(inrAmount)} to ${draftParty.name}, paying ${totalTokenAmount} ${symbol}`
            }
          />
          {notEnough ? (
            <Text variant="captionMedium" color={colors.status.warning.fg} align="center" accessibilityLiveRegion="polite">
              {`You have ${fromBalance} ${symbol}. This payment needs ${totalTokenAmount}.`}
            </Text>
          ) : null}
        </View>
      }
    >
      {/* Header: back, and the Seeker perk badge when it applies. The amount is the hero below, not the title. */}
      <View style={styles.header}>
        <Touchable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back to edit payee" style={styles.backButton}>
          <Icon name="back" size={24} color={colors.text.primary} />
        </Touchable>
        {hasSgt ? (
          <View style={styles.seekerBadge} accessibilityRole="text" accessibilityLabel="Seeker owner">
            <Text variant="micro" color={colors.text.primary}>
              Seeker
            </Text>
          </View>
        ) : null}
      </View>

      {/* 1. Rupees first: what the shop gets. The only large text on the screen. */}
      <View style={styles.hero}>
        <Text variant="amountHero" color={colors.text.primary} accessibilityRole="header" accessibilityLabel={`Paying ${formatINR(inrAmount)} to ${draftParty.name}`}>
          {formatINR(inrAmount)}
        </Text>
        <Text variant="bodySMedium" color={colors.text.secondary}>
          over UPI
        </Text>
      </View>

      <View style={styles.cards}>
        {/* 2. To and from, in one card: who gets it, then what pays for it. */}
        <Card padded={false} style={styles.card}>
          <View style={styles.row}>
            <Avatar size={layout.avatar} visual={resolvePartyVisual(draftParty.upiId, draftParty.name)} />
            <View style={styles.grow}>
              <Text variant="bodySemibold" color={colors.text.primary} numberOfLines={1}>
                {draftParty.name}
              </Text>
              <Text variant="caption" color={colors.text.secondary} numberOfLines={1}>
                {vpaSub}
              </Text>
            </View>
            <Touchable
              onPress={() => {
                dispatch({ type: 'clearPayee' });
                router.replace({ pathname: '/pay/to', params: { amount: draft.amountInr.toString(), token, clearUpi: 'true' } });
              }}
              accessibilityRole="button"
              accessibilityLabel="Change payee"
              style={styles.iconButton}
            >
              <Icon name="close" size={20} color={colors.text.secondary} />
            </Touchable>
          </View>
          <View style={styles.rowDivider}><Divider /></View>
          <Touchable
            onPress={() => setPayWithSheetOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={`Pay with ${symbol}${testToken ? ', devnet test token' : ''}, balance ${fromBalance} ${symbol}. Tap to change token.`}
            style={styles.row}
          >
            <TokenMark logo={fromLogo} symbol={symbol} size={layout.avatar} />
            <View style={styles.grow}>
              <Text variant="bodySemibold" color={colors.text.primary}>
                {testToken ? `${symbol} (test)` : symbol}
              </Text>
              <Text variant="caption" color={colors.text.secondary}>
                {`Balance ${fromBalance} ${symbol}`}
              </Text>
            </View>
            <View style={styles.iconButton}>
              <Icon name="chevronRight" size={20} color={colors.text.secondary} />
            </View>
          </Touchable>
        </Card>

        {/* 3. Spend Guard's verdict on that token: one tinted line, tap for the reasons. */}
        <View>
          <SpendGuardRow guard={guard} loading={guardLoading} chip />
          {feeFree && token !== 'USDC' ? (
            <Text variant="captionMedium" color={colors.status.success.fg} style={styles.perk}>
              {hasSgt ? 'Seeker owner: no swap fee' : 'Seeker perk: 0% fee with SKR'}
            </Text>
          ) : null}
        </View>

        {/* 4. What you spend: token total with its icon, its rupee worth, the price lock, the fee. */}
        <Card padded={false} style={styles.card}>
          <View style={styles.totalBlock}>
            <View style={styles.totalHead}>
              <Text variant="captionMedium" color={colors.text.secondary}>
                You pay
              </Text>
              {quoted ? (
                <View
                  style={[styles.lockChip, quoteExpired && styles.lockChipExpired]}
                  accessibilityLiveRegion="polite"
                  accessibilityLabel={quoteExpired ? 'Price expired' : `Price locked for ${mmss(secondsLeft)}`}
                >
                  <Icon name="lock" size={12} color={quoteExpired ? colors.status.warning.fg : colors.text.accent} />
                  <Text variant="micro" color={quoteExpired ? colors.status.warning.fg : colors.text.accent}>
                    {quoteExpired ? 'Expired' : mmss(secondsLeft)}
                  </Text>
                </View>
              ) : null}
            </View>
            <View style={styles.totalAmount}>
              <TokenMark logo={fromLogo} symbol={symbol} size={space.xl} />
              <Swap swapKey={`${token}:${totalTokenAmount}`} kind="text">
                <Text variant="amountCard" color={colors.text.primary} numberOfLines={1} adjustsFontSizeToFit>
                  {loading && !quoted ? '—' : `${totalTokenAmount} ${symbol}`}
                </Text>
              </Swap>
            </View>
            {totalInr > 0 ? (
              <Text variant="captionMedium" color={colors.text.secondary}>
                {`≈ ${formatINR(totalInr)} incl. all fees`}
              </Text>
            ) : null}
          </View>
          <View style={styles.rowDivider}><Divider /></View>
          <View style={styles.feeRow}>
            <Text variant="caption" color={colors.text.secondary}>
              {feeFree && token !== 'USDC' ? 'SolUPI fee' : 'SolUPI fee (0.5%, min ₹1)'}
            </Text>
            <Text variant="amountS" color={feeInr === 0 ? colors.status.success.fg : colors.text.primary}>
              {feeInr === 0 ? 'Free' : formatINR(feeInr)}
            </Text>
          </View>
          <View style={styles.rowDivider}><Divider /></View>
          <Touchable
            onPress={() => setDetailsOpen((o) => !o)}
            accessibilityRole="button"
            accessibilityState={{ expanded: detailsOpen }}
            accessibilityLabel={detailsOpen ? 'Hide payment details' : 'Show payment details'}
            style={styles.detailsToggle}
          >
            <Text variant="bodySMedium" color={colors.text.primary}>
              Details
            </Text>
            <View style={detailsOpen ? styles.flipped : undefined}>
              <Icon name="chevronDown" size={20} color={colors.text.secondary} />
            </View>
          </Touchable>
          {detailsOpen ? (
            <View style={styles.details}>
              {[
                [token === 'USDC' ? 'Rate' : 'Effective rate', formatRate(symbol, token === 'USDC' ? effectiveRate : token === 'SOL' ? solRate : splRate)],
                ['Route', token === 'USDC' ? 'USDC → UPI' : `${symbol} → USDC → UPI`],
                ['Network fee', token === 'USDC' ? '~0.000005 SOL' : '~0.00001 SOL'],
              ].map(([label, value]) => (
                // Same row as the fee above: one label size, one value size across the whole card.
                <View key={label} style={styles.detailRow}>
                  <Text variant="caption" color={colors.text.secondary}>
                    {label}
                  </Text>
                  <Text variant="amountS" color={colors.text.primary}>
                    {value}
                  </Text>
                </View>
              ))}
              <Text variant="caption" color={colors.text.secondary}>
                {testToken ? `Price data by CoinGecko · ${testToken.label}` : 'Price data by CoinGecko'}
              </Text>
            </View>
          ) : null}
        </Card>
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
            {token === 'USDC' && <Icon name="check" size={20} color={colors.selected.fg} />}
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
            {token === 'SOL' && <Icon name="check" size={20} color={colors.selected.fg} />}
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
                {selected && <Icon name="check" size={20} color={colors.selected.fg} />}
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
    justifyContent: 'space-between',
    minHeight: layout.headerHeight,
    paddingHorizontal: space.xs,
  },
  backButton: {
    width: layout.touch,
    height: layout.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: {
    gap: space.xxs,
    paddingHorizontal: layout.screenX,
    paddingTop: space.xs,
    paddingBottom: space.xl,
  },
  cards: {
    gap: space.sm,
    paddingHorizontal: layout.screenX,
  },
  card: {
    overflow: 'hidden',
  },
  // Every row in every card: 16 in from the card edge, 56 tall, icon and text 12 apart.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: layout.rowMinHeight,
    paddingLeft: space.md,
    paddingRight: space.xxs,
    paddingVertical: space.sm,
  },
  rowDivider: {
    marginHorizontal: space.md,
  },
  grow: {
    flex: 1,
    minWidth: 0,
    gap: space.xxs,
  },
  iconButton: {
    width: layout.touch,
    height: layout.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  perk: {
    paddingTop: space.xs,
    paddingHorizontal: space.md,
  },
  totalBlock: {
    gap: space.xxs,
    padding: space.md,
  },
  totalHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  lockChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xxs,
    paddingHorizontal: space.xs,
    paddingVertical: space.xxs,
    borderRadius: radius.pill,
    backgroundColor: colors.chip,
  },
  lockChipExpired: {
    backgroundColor: colors.status.warning.bg,
  },
  totalAmount: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingTop: space.xxs,
  },
  feeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    minHeight: layout.touch,
    paddingHorizontal: space.md,
  },
  detailsToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: layout.touch,
    paddingLeft: space.md,
    paddingRight: space.sm,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    minHeight: layout.buttonHeightSm - space.sm,
  },
  flipped: {
    transform: [{ rotate: '180deg' }],
  },
  details: {
    paddingHorizontal: space.md,
    paddingBottom: space.md,
  },
  actionSection: {
    gap: space.sm,
    width: '100%',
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
    borderColor: colors.selected.border,
    backgroundColor: colors.selected.bg,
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
