import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { Buffer } from 'buffer';
import { Transaction } from '@solana/web3.js';
import {
  AppHeader,
  BottomSheet,
  Button,
  Card,
  Chip,
  DetailRow,
  Divider,
  Icon,
  Screen,
  Text,
  Touchable,
  useToast,
} from '@/components';
import { getSwapQuote, getTokenPrices, type PricesResponse, type SwapQuoteResponse } from '@/api/swap';
import { formatTokenAmount, floorTokenAmount, formatINR } from '@/lib/format';
import { colors, fonts, inputReset, layout, radius, space, tokenLogos } from '@/theme';
import { connection, refreshTokensSoon, useTokens, useWallet } from '@/wallet';
import { useAppState } from '@/state/AppState';
import { DEVNET_USDC_MINT, SOL_MINT } from '@/wallet/tokens';

type TokenPair = 'SOL' | 'USDC';

const MINT_BY_SYMBOL: Record<TokenPair, string> = {
  SOL: SOL_MINT,
  USDC: DEVNET_USDC_MINT,
};

const DECIMALS_BY_SYMBOL: Record<TokenPair, number> = {
  SOL: 9,
  USDC: 6,
};

/** The devnet swap desk accepts up to 5 USDC of value per swap (backend `desk.ts`). */
const DESK_CAP_USDC = 5;
/** Live prices refresh this often, with or without a wallet. */
const PRICE_REFRESH_MS = 30_000;

/**
 * Swap tab (screens 50, 43, 51):
 * - Live Jupiter quotes + devnet swap desk
 * - Debounced 400ms quote requests
 * - 30s auto-refresh countdown
 * - Review swap bottom sheet (screen 43)
 * - Atomic devnet transaction with desk partial signature
 * - Success state (screen 51) with Solscan devnet link
 */
export default function SwapScreen() {
  const wallet = useWallet();
  const { tokens, refresh: refreshTokens } = useTokens();
  const { refreshHistory } = useAppState();
  const toast = useToast();

  const [inToken, setInToken] = useState<TokenPair>('SOL');
  const [outToken, setOutToken] = useState<TokenPair>('USDC');
  const [inAmount, setInAmount] = useState('');
  const [inputFocused, setInputFocused] = useState(false);
  const [quote, setQuote] = useState<SwapQuoteResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number>(30);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [swapping, setSwapping] = useState(false);
  const [swapDone, setSwapDone] = useState(false);
  const [txSignature, setTxSignature] = useState<string | null>(null);
  const [prices, setPrices] = useState<PricesResponse | null>(null);
  /** The backend refused the amount as over the desk cap (prices moved since our own check). */
  const [capHit, setCapHit] = useState(false);

  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countdownTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const inTokenInfo = tokens.find((t) => t.mint === MINT_BY_SYMBOL[inToken]);
  const outTokenInfo = tokens.find((t) => t.mint === MINT_BY_SYMBOL[outToken]);

  const inBalance = inTokenInfo?.amount ?? 0;

  // Convert human input amount to integer base units string
  const toBaseUnitsString = (val: string, decimals: number): string | null => {
    const clean = val.trim();
    if (!clean || isNaN(Number(clean)) || Number(clean) <= 0) return null;
    const [intPart = '0', fracPart = ''] = clean.split('.');
    const paddedFrac = (fracPart + '0'.repeat(decimals)).slice(0, decimals);
    try {
      const base = BigInt(intPart) * 10n ** BigInt(decimals) + BigInt(paddedFrac);
      return base.toString();
    } catch {
      return null;
    }
  };

  const usdPrice = (sym: TokenPair) => prices?.[MINT_BY_SYMBOL[sym]]?.usdPrice ?? null;
  const inUsd = usdPrice(inToken);
  const outUsd = usdPrice(outToken);
  // Largest input the desk accepts, 2% under the cap so a small price move doesn't refuse it.
  const maxIn = inUsd ? formatTokenAmount((DESK_CAP_USDC * 0.98) / inUsd, inToken === 'USDC' ? 2 : 4) : null;
  const overCap = capHit || (maxIn !== null && Number(inAmount) > Number(maxIn));

  // Live prices for the rate, the estimate and the per-swap max. They don't need a wallet,
  // so the screen shows a real price before connecting and when a quote is refused.
  useEffect(() => {
    let alive = true;
    const load = () =>
      getTokenPrices([SOL_MINT, DEVNET_USDC_MINT])
        .then((p) => alive && setPrices(p))
        .catch(() => undefined); // keep the last good prices
    load();
    const id = setInterval(load, PRICE_REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  const fetchQuote = useCallback(async () => {
    setCapHit(false);
    if (!wallet.address || (maxIn !== null && Number(inAmount) > Number(maxIn))) {
      setQuote(null);
      setErrorMsg(null);
      return;
    }
    const baseUnits = toBaseUnitsString(inAmount, DECIMALS_BY_SYMBOL[inToken]);
    if (!baseUnits || BigInt(baseUnits) <= 0n) {
      setQuote(null);
      setErrorMsg(null);
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const q = await getSwapQuote({
        wallet: wallet.address,
        inputMint: MINT_BY_SYMBOL[inToken],
        outputMint: MINT_BY_SYMBOL[outToken],
        amount: baseUnits,
      });
      setQuote(q);
      const remainingSecs = Math.max(1, Math.floor((q.expiresAt - Date.now()) / 1000));
      setCountdown(remainingSecs);
    } catch (err: any) {
      setQuote(null);
      if (err?.code === 'DESK_LIQUIDITY') {
        setErrorMsg('Insufficient desk liquidity on devnet.');
      } else if (err?.code === 'SWAP_TOO_LARGE') {
        setErrorMsg(null);
        setCapHit(true);
      } else if (err?.code === 'SWAP_UNAVAILABLE') {
        setErrorMsg('Devnet swap desk is currently unavailable.');
      } else if (err?.code === 'PRICE_UNAVAILABLE') {
        setErrorMsg('Jupiter price currently unavailable.');
      } else {
        setErrorMsg(err?.message ?? 'Could not get swap quote.');
      }
    } finally {
      setLoading(false);
    }
  }, [wallet.address, inAmount, inToken, outToken, maxIn]);

  // Debounced quote fetch (400ms)
  useEffect(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      fetchQuote();
    }, 400);

    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [fetchQuote]);

  // Countdown timer & auto-requote
  useEffect(() => {
    if (countdownTimer.current) clearInterval(countdownTimer.current);

    if (quote && !swapDone) {
      countdownTimer.current = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            fetchQuote();
            return 30;
          }
          return prev - 1;
        });
      }, 1000);
    }

    return () => {
      if (countdownTimer.current) clearInterval(countdownTimer.current);
    };
  }, [quote, swapDone, fetchQuote]);

  // Flip tokens
  const flipTokens = () => {
    setInToken((prev) => (prev === 'SOL' ? 'USDC' : 'SOL'));
    setOutToken((prev) => (prev === 'SOL' ? 'USDC' : 'SOL'));
    setQuote(null);
    setCapHit(false);
  };

  // Output amount, floored: "You get at least X" must never promise more than the desk sends.
  // Without a quote (no wallet yet, over the cap, or loading) show a live estimate after the 0.5% fee.
  const estimatedOut = inUsd && outUsd && Number(inAmount) > 0 ? ((Number(inAmount) * inUsd) / outUsd) * 0.995 : null;
  const outDisplayAmount = quote
    ? formatTokenAmount(Number(quote.outAmount) / 10 ** DECIMALS_BY_SYMBOL[outToken], outToken === 'USDC' ? 4 : 6)
    : estimatedOut
      ? `≈ ${formatTokenAmount(estimatedOut, outToken === 'USDC' ? 4 : 6)}`
      : '—';

  // Human-readable rate
  const rateDisplay = quote
    ? inToken === 'SOL'
      ? `1 SOL = ${(Number(quote.outAmount) / 1e6 / (Number(quote.inAmount) / 1e9)).toFixed(2)} USDC`
      : `1 USDC = ${(Number(quote.outAmount) / 1e9 / (Number(quote.inAmount) / 1e6)).toFixed(6)} SOL`
    : inUsd && outUsd
      ? inToken === 'SOL'
        ? `1 SOL = ${(inUsd / outUsd).toFixed(2)} USDC`
        : `1 USDC = ${(inUsd / outUsd).toFixed(6)} SOL`
      : '—';

  // INR estimations
  const inInrPrice = prices?.[MINT_BY_SYMBOL[inToken]]?.inrPrice ?? inTokenInfo?.inrPrice;
  const inInr = inInrPrice && Number(inAmount) > 0 ? formatINR(Number(inAmount) * inInrPrice) : null;

  const outInrPrice = prices?.[MINT_BY_SYMBOL[outToken]]?.inrPrice ?? outTokenInfo?.inrPrice;
  const outUnits = quote ? Number(quote.outAmount) / 10 ** DECIMALS_BY_SYMBOL[outToken] : estimatedOut;
  const outInr = outInrPrice && outUnits ? formatINR(outUnits * outInrPrice) : null;

  // SolUPI fee display (0.5% · {feeAmount} {outToken})
  const feeDisplayAmount = quote
    ? floorTokenAmount(
        Number(quote.feeAmount) / 10 ** DECIMALS_BY_SYMBOL[outToken],
        outToken === 'USDC' ? 4 : 6, // fees are tiny: fewer places would show a real charge as 0
      )
    : null;
  const solUpiFeeDisplay = feeDisplayAmount
    ? `0.5% · ${feeDisplayAmount} ${outToken}`
    : '0.5%';

  // Network fee and account setup fee displays
  const netFeeSol = quote?.networkFeeLamports
    ? Number(quote.networkFeeLamports) / 1e9
    : 0.00001;
  const netFeeDisplay = `${netFeeSol.toFixed(5)} SOL`;

  const setupFeeSol = quote?.accountSetupLamports
    ? Number(quote.accountSetupLamports) / 1e9
    : 0;
  const setupFeeDisplay =
    setupFeeSol > 0 ? `${setupFeeSol.toFixed(5)} SOL (one-time)` : null;

  // Execute Swap transaction
  const executeSwap = async () => {
    if (!quote?.txBase64) return;
    setSwapping(true);
    try {
      const txBuffer = Buffer.from(quote.txBase64, 'base64');
      const tx = Transaction.from(txBuffer);
      const signature = await wallet.signAndSendTransaction(tx, connection);
      setTxSignature(signature);
      setReviewOpen(false);
      setSwapDone(true);
      // Every screen shares the token store; re-read now and again while RPC nodes catch up.
      refreshTokensSoon(wallet.address);
      setTimeout(() => void refreshHistory(), 4_000);
      setTimeout(() => void refreshHistory(), 12_000);
    } catch (err: any) {
      toast.show(err?.message ?? 'Swap transaction failed', 'alert');
    } finally {
      setSwapping(false);
    }
  };

  const openExplorer = async () => {
    if (!txSignature) return;
    const url = `https://solscan.io/tx/${txSignature}?cluster=devnet`;
    try {
      await Linking.openURL(url);
    } catch {
      toast.show('Could not open browser', 'alert');
    }
  };

  const resetSwap = () => {
    setSwapDone(false);
    setTxSignature(null);
    setInAmount('');
    setQuote(null);
  };

  // Screen 51: Swap done state
  if (swapDone) {
    return (
      <Screen edges={['top', 'bottom']}>
        <View style={styles.doneContainer}>
          <View style={styles.doneCenter}>
            <View style={styles.doneCheckCircle}>
              <Icon name="check" size="xl" color={colors.status.success.fg} />
            </View>
            <Text variant="display" tone="primary" style={styles.doneTitle}>
              {`Swapped ${inAmount} ${inToken}`}
            </Text>
            <Text variant="body" tone="secondary">
              {`You got ${outDisplayAmount} ${outToken}`}
            </Text>
          </View>

          <View style={styles.doneActions}>
            <Button
              label="Back to swap"
              kind="primary"
              size="lg"
              onPress={resetSwap}
              accessibilityLabel="Back to swap"
            />
            <Button
              label="View on Solana Explorer"
              kind="secondary"
              size="lg"
              onPress={openExplorer}
              accessibilityLabel="View on Solana Explorer"
            />
          </View>
        </View>
      </Screen>
    );
  }

  const netFeeLamports = BigInt(quote?.networkFeeLamports ?? 10000);
  const setupLamports = BigInt(quote?.accountSetupLamports ?? 0);
  const totalFeeSol = Number(netFeeLamports + setupLamports) / 1e9;
  const solTokenInfo = tokens.find((t) => t.mint === MINT_BY_SYMBOL.SOL);
  const solBalance = solTokenInfo?.amount ?? 0;

  const isAmountValid = Number(inAmount) > 0;
  const isInputBalanceSufficient = Number(inAmount) <= inBalance;
  const isSolSufficient =
    inToken === 'SOL'
      ? solBalance >= Number(inAmount) + totalFeeSol
      : solBalance >= totalFeeSol;

  const canReview = !!quote && isAmountValid && isInputBalanceSufficient && isSolSufficient && !overCap && !errorMsg && !loading;

  // "Max" fills the most this wallet can swap now: the desk limit, the balance, and SOL kept back for fees.
  const spendable = wallet.address ? Math.max(0, inToken === 'SOL' ? inBalance - totalFeeSol - 0.001 : inBalance) : Infinity;
  const maxFill = maxIn !== null ? formatTokenAmount(Math.min(Number(maxIn), spendable), inToken === 'USDC' ? 2 : 4) : null;

  return (
    <Screen
      edges={['top']}
      header={<AppHeader title="Swap" variant="large" leading={false} />}
      onRefresh={() =>
        Promise.all([
          refreshTokens(),
          getTokenPrices([SOL_MINT, DEVNET_USDC_MINT]).then(setPrices),
          fetchQuote(),
        ])
      }
      footer={
        <View style={styles.footerWrap}>
          {overCap && isAmountValid ? (
            <Text variant="caption" style={styles.errorInline}>
              {`Devnet limit: up to ${maxIn ?? '5 USDC of'} ${inToken} per swap.`}
            </Text>
          ) : errorMsg ? (
            <Text variant="caption" style={styles.errorInline}>
              {errorMsg}
            </Text>
          ) : !wallet.address ? (
            <Text variant="caption" tone="secondary" style={styles.countdownText}>
              Live price. Connect a wallet to get an exact quote.
            </Text>
          ) : !isInputBalanceSufficient && isAmountValid ? (
            <Text variant="caption" style={styles.errorInline}>
              {`Insufficient ${inToken} balance.`}
            </Text>
          ) : !isSolSufficient && isAmountValid ? (
            <Text variant="caption" style={styles.errorInline}>
              {inToken === 'SOL'
                ? 'Insufficient SOL balance for swap and network fees.'
                : 'Insufficient SOL for network fee.'}
            </Text>
          ) : quote ? (
            <Text variant="caption" tone="secondary" style={styles.countdownText}>
              {`Quote refreshes in ${countdown}s`}
            </Text>
          ) : null}

          {wallet.address ? (
            <Button
              label={loading ? 'Getting quote...' : 'Review swap'}
              kind="primary"
              size="lg"
              disabled={!canReview}
              loading={loading}
              onPress={() => setReviewOpen(true)}
              accessibilityLabel="Review swap"
            />
          ) : (
            <Button
              label="Connect wallet"
              kind="primary"
              size="lg"
              onPress={() => {
                wallet.openWallet().catch((e: Error) => toast.show(e?.message ?? 'Could not connect wallet', 'alert'));
              }}
              accessibilityLabel="Connect wallet to swap"
            />
          )}
        </View>
      }
    >
      <View style={styles.body}>
        {/* You pay card */}
        <Card style={styles.swapCard}>
          <View style={styles.cardHeaderRow}>
            <Text variant="caption" tone="secondary">
              You pay
            </Text>
            <View style={styles.headerRight}>
              {wallet.address ? (
                <Text variant="caption" tone="secondary">
                  {`Balance ${floorTokenAmount(inBalance, inToken === 'USDC' ? 2 : 4)} ${inToken}`}
                </Text>
              ) : null}
              {maxFill && Number(maxFill) > 0 ? (
                <Chip label={`Max ${maxFill}`} compact onPress={() => setInAmount(maxFill)} />
              ) : null}
            </View>
          </View>

          <View style={styles.cardInputRow}>
            <Touchable
              onPress={flipTokens}
              accessibilityRole="button"
              accessibilityLabel={`Select token, currently ${inToken}`}
              style={styles.tokenPill}
            >
              <Image
                source={inToken === 'SOL' ? tokenLogos.sol : tokenLogos.usdc}
                style={styles.pillLogo}
                accessible={false}
              />
              <Text variant="bodyMedium" tone="primary">
                {inToken}
              </Text>
              <Icon name="chevronDown" size="sm" color={colors.text.secondary} />
            </Touchable>

            <TextInput
              value={inAmount}
              onChangeText={setInAmount}
              onFocus={() => setInputFocused(true)}
              onBlur={() => setInputFocused(false)}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.text.muted}
              style={[styles.amountInput, inputFocused && styles.amountInputFocused]}
              accessibilityLabel={`Pay amount in ${inToken}`}
            />
          </View>

          {inInr ? (
            <Text variant="caption" tone="secondary" style={styles.subInr}>
              {`≈ ${inInr}`}
            </Text>
          ) : null}
        </Card>

        {/* Center Flip Button */}
        <View style={styles.flipWrapper}>
          <Touchable
            onPress={flipTokens}
            accessibilityRole="button"
            accessibilityLabel="Switch swap pair"
            style={styles.flipDisc}
          >
            <Icon name="swap" size="md" color={colors.text.primary} />
          </Touchable>
        </View>

        {/* You get card */}
        <Card style={styles.swapCard}>
          <View style={styles.cardHeaderRow}>
            <Text variant="caption" tone="secondary">
              You get
            </Text>
            {/* ≈ ₹ sits in the header row (empty on the right) instead of its own row: keeps the details card above the CTA on 800dp phones. */}
            {outInr ? (
              <Text variant="caption" tone="secondary">
                {`≈ ${outInr}`}
              </Text>
            ) : null}
          </View>

          <View style={styles.cardInputRow}>
            <Touchable
              onPress={flipTokens}
              accessibilityRole="button"
              accessibilityLabel={`Output token, currently ${outToken}`}
              style={styles.tokenPill}
            >
              <Image
                source={outToken === 'SOL' ? tokenLogos.sol : tokenLogos.usdc}
                style={styles.pillLogo}
                accessible={false}
              />
              <Text variant="bodyMedium" tone="primary">
                {outToken}
              </Text>
              <Icon name="chevronDown" size="sm" color={colors.text.secondary} />
            </Touchable>

            <Text variant="display" tone="primary" style={styles.amountOutput}>
              {outDisplayAmount}
            </Text>
          </View>

        </Card>

        {/* Swap details: the live price as soon as there is one; fees once the desk has quoted. */}
        {quote || rateDisplay !== '—' ? (
        <Card style={styles.detailsCard}>
          <DetailRow label={quote ? 'Rate · Jupiter' : 'Live price'} value={rateDisplay} />
          {maxIn ? (
            <>
              <Divider inset={space.xs} />
              <DetailRow label="Devnet limit" value={`${maxIn} ${inToken} per swap`} />
            </>
          ) : null}
          {quote ? (
          <>
          <Divider inset={space.xs} />
          <DetailRow label="SolUPI fee" value={solUpiFeeDisplay} />
          <Divider inset={space.xs} />
          <DetailRow label="Network fee" value={netFeeDisplay} />
          {setupFeeDisplay ? (
            <>
              <Divider inset={space.xs} />
              <DetailRow label="Account setup" value={setupFeeDisplay} />
            </>
          ) : null}
          </>
          ) : null}
        </Card>
        ) : null}
      </View>

      {/* Screen 43: Review swap BottomSheet */}
      <BottomSheet
        visible={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title="Review swap"
      >
        <View style={styles.sheetContent}>
          <Card style={styles.sheetCard}>
            <DetailRow label="You pay" value={`${inAmount} ${inToken}`} />
            <Divider inset={space.xs} />
            <DetailRow
              label="You get at least"
              value={`${outDisplayAmount} ${outToken}`}
            />
            <Divider inset={space.xs} />
            <DetailRow label="Rate" value={rateDisplay} />
            <Divider inset={space.xs} />
            <DetailRow label="Route" value="Jupiter price" />
            <Divider inset={space.xs} />
            <DetailRow label="SolUPI fee" value={solUpiFeeDisplay} />
            <Divider inset={space.xs} />
            <DetailRow label="Network fee" value={netFeeDisplay} />
            {setupFeeDisplay ? (
              <>
                <Divider inset={space.xs} />
                <DetailRow label="Account setup" value={setupFeeDisplay} />
              </>
            ) : null}
          </Card>

          <View style={styles.sheetActions}>
            <Button
              label={`Swap ${inAmount} ${inToken}`}
              kind="primary"
              size="lg"
              loading={swapping}
              disabled={swapping}
              onPress={executeSwap}
              accessibilityLabel={`Swap ${inAmount} ${inToken}`}
            />
            <Button
              label="Cancel"
              kind="secondary"
              size="lg"
              disabled={swapping}
              onPress={() => setReviewOpen(false)}
              accessibilityLabel="Cancel swap"
            />
          </View>
        </View>
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: space.md,
    paddingTop: space.xs,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  swapCard: {
    padding: space.md,
    gap: space.sm,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardInputRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tokenPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  pillLogo: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  amountInput: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 28,
    color: colors.text.primary,
    textAlign: 'right',
    padding: space.xs,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: radius.input,
    minWidth: 0,
    ...inputReset,
  },
  amountInputFocused: {
    borderColor: colors.action.primary,
  },
  amountOutput: {
    flex: 1,
    textAlign: 'right',
    fontSize: 28,
  },
  subInr: {
    textAlign: 'right',
  },
  // The flip disc overlaps both cards instead of taking its own row (body gap + half the disc).
  flipWrapper: {
    alignItems: 'center',
    marginVertical: -(space.md + space.sm),
    zIndex: 10,
  },
  flipDisc: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailsCard: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  footerWrap: {
    paddingBottom: space.md,
    paddingTop: space.xs,
    gap: space.xs,
  },
  errorInline: {
    color: colors.status.error.fg,
    textAlign: 'center',
  },
  countdownText: {
    textAlign: 'center',
  },
  sheetContent: {
    gap: space.md,
    paddingBottom: space.sm,
  },
  sheetCard: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  sheetActions: {
    gap: space.xs,
  },
  doneContainer: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: layout.screenX,
    paddingBottom: space.md,
  },
  doneCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  doneCheckCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.status.success.fg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
  doneTitle: {
    textAlign: 'center',
  },
  doneActions: {
    gap: space.xs,
  },
});
