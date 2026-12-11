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
  DetailRow,
  Divider,
  Icon,
  Screen,
  Text,
  Touchable,
  useToast,
} from '@/components';
import { getSwapQuote, type SwapQuoteResponse } from '@/api/swap';
import { formatTokenAmount, floorTokenAmount, formatINR } from '@/lib/format';
import { colors, fonts, inputReset, layout, radius, space, tokenLogos } from '@/theme';
import { connection, useTokens, useWallet } from '@/wallet';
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

  const fetchQuote = useCallback(async () => {
    if (!wallet.address) return;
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
        setErrorMsg('Swap amount exceeds 5 USDC cap.');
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
  }, [wallet.address, inAmount, inToken, outToken]);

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
  };

  // Output amount, floored: "You get at least X" must never promise more than the desk sends.
  const outDisplayAmount = quote
    ? formatTokenAmount(Number(quote.outAmount) / 10 ** DECIMALS_BY_SYMBOL[outToken], outToken === 'USDC' ? 4 : 6)
    : '—';

  // Human-readable rate
  const rateDisplay = quote
    ? inToken === 'SOL'
      ? `1 SOL = ${(Number(quote.outAmount) / 1e6 / (Number(quote.inAmount) / 1e9)).toFixed(2)} USDC`
      : `1 USDC = ${(Number(quote.outAmount) / 1e9 / (Number(quote.inAmount) / 1e6)).toFixed(6)} SOL`
    : '—';

  // INR estimations
  const inInr =
    inTokenInfo?.inrPrice && Number(inAmount) > 0
      ? formatINR(Number(inAmount) * inTokenInfo.inrPrice)
      : null;

  const outInr =
    outTokenInfo?.inrPrice && quote
      ? formatINR((Number(quote.outAmount) / 10 ** DECIMALS_BY_SYMBOL[outToken]) * outTokenInfo.inrPrice)
      : null;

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
      await refreshTokens();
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

  const canReview = isAmountValid && isInputBalanceSufficient && isSolSufficient && !errorMsg && !loading;

  return (
    <Screen
      edges={['top']}
      header={<AppHeader title="Swap" variant="large" leading={false} />}
      footer={
        <View style={styles.footerWrap}>
          {errorMsg ? (
            <Text variant="caption" style={styles.errorInline}>
              {errorMsg}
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

          <Button
            label={loading ? 'Getting quote...' : 'Review swap'}
            kind="primary"
            size="lg"
            disabled={!canReview}
            loading={loading}
            onPress={() => setReviewOpen(true)}
            accessibilityLabel="Review swap"
          />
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
            <Text variant="caption" tone="secondary">
              {`Balance ${floorTokenAmount(inBalance, inToken === 'USDC' ? 2 : 4)} ${inToken}`}
            </Text>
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

        {/* Swap details: only once there is a quote; a card of dashes says nothing. */}
        {quote ? (
        <Card style={styles.detailsCard}>
          <DetailRow label="Rate · Jupiter" value={rateDisplay} />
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
