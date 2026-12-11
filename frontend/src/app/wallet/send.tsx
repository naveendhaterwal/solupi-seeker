import { useEffect, useState } from 'react';
import { Keyboard, StyleSheet, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import {
  AppHeader,
  Button,
  Card,
  ChipGroup,
  DetailRow,
  Icon,
  ReviewTransferSheet,
  Screen,
  Text,
  Touchable,
  useToast,
} from '@/components';
import { useShake } from '@/components/motion/useShake';
import { NETWORK, NETWORK_FEE_SOL } from '@/data/mock';
import { explorerTxUrl, openExplorer } from '@/lib/explorer';
import { buildSend, connection, toBaseUnits } from '@/wallet/solana';
import { floorTokenAmount, formatINR } from '@/lib/format';
import { useTokens } from '@/wallet';
import { useAppState } from '@/state/AppState';
import { colors, fonts, inputReset, layout, logos, radius, space, type } from '@/theme';

type Token = 'USDC' | 'SOL';
const TOKENS = [
  { value: 'USDC', label: 'USDC' },
  { value: 'SOL', label: 'SOL' },
] as const;

const isAddress = (v: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v.trim());
const NOTE_MAX = 50;
// The Max pill is 32pt tall; the slop takes its touch target past 44pt (rule 10).
const MAX_SLOP = { top: space.xs, bottom: space.xs, left: space.xs, right: space.xs };
const short = (v: string) => (v.length > 20 ? `${v.slice(0, 6)}…${v.slice(-4)}` : v);

export default function SendScreen() {
  const { usdc, sol, rate, wallet, balance } = useAppState();
  const toast = useToast();
  const [token, setToken] = useState<Token>('USDC');
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [review, setReview] = useState(false);
  const [stage, setStage] = useState<'review' | 'sending' | 'sent'>('review');
  const [signature, setSignature] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  const available = token === 'USDC' ? usdc : Math.max(0, sol - NETWORK_FEE_SOL);
  const digits = token === 'USDC' ? 2 : 4;
  // Floor, never round: Max must not put in more than the wallet holds (0.04996 SOL rounded is 0.0500, which fails).
  const maxAmount = (Math.floor(available * 10 ** digits + 1e-9) / 10 ** digits).toFixed(digits);
  const value = Number(amount) || 0;
  // ₹ from real prices only: the USDC rate, or CoinGecko's live SOL price. No price, no ₹ line.
  const { tokens } = useTokens();
  const solInr = tokens.find((t) => t.symbol === 'SOL')?.inrPrice ?? 0;
  const unitInr = token === 'USDC' ? rate : solInr;
  const inr = unitInr > 0 ? value * unitInr : null;
  const validTo = isAddress(to);
  const over = value > available;
  const ready = validTo && value > 0 && !over;
  const toError = to.length > 3 && !validTo && !to.includes(' ') ? 'Enter a Solana wallet address' : null;

  const toShake = useShake();
  const amountShake = useShake();
  const { shake: shakeTo } = toShake;
  const { shake: shakeAmount } = amountShake;
  useEffect(() => {
    if (toError) shakeTo();
  }, [toError, shakeTo]);
  useEffect(() => {
    if (over) shakeAmount();
  }, [over, shakeAmount]);

  const onAmount = (t: string) => {
    const clean = t.replace(',', '.').replace(/[^0-9.]/g, '');
    const [i, d] = clean.split('.');
    setAmount(d !== undefined ? `${i}.${d.slice(0, token === 'USDC' ? 2 : 4)}` : i);
  };

  /** A real Solana transfer, signed by the user's wallet after they approved it in this sheet. */
  const send = async () => {
    const cfg = balance.config;
    if (!wallet.address || !cfg) return;
    setStage('sending');
    setSendError(null);
    try {
      const units = token === 'SOL' ? toBaseUnits(amount, 9) : toBaseUnits(amount, cfg.usdcDecimals);
      const tx = await buildSend(wallet.address, to.trim(), token, units, { mint: cfg.usdcMint, decimals: cfg.usdcDecimals });
      const sig = await wallet.signAndSendTransaction(tx, connection);
      setSignature(sig);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setStage('sent');
      setReview(false);
      balance.refresh();
    } catch (e) {
      const msg = (e as Error).message || 'The transfer didn’t go through. Nothing was sent.';
      setSendError(msg);
      toast.show(msg, 'alert');
      setStage('review');
    }
  };

  // Screen 46: Send sent
  if (stage === 'sent') {
    return (
      <Screen
        edges={['top', 'bottom']}
        contentStyle={styles.sentContent}
        footer={
          <View style={styles.sentActions}>
            <Button
              label="Close"
              onPress={() => router.back()}
            />
            {signature ? (
              <Button
                label="View on Solana Explorer"
                kind="secondary"
                onPress={() => openExplorer(explorerTxUrl(signature))}
              />
            ) : null}
          </View>
        }
      >
        <View style={styles.sentHero}>
          <View style={styles.sentDisc}>
            <Icon name="check" size="lg" color={colors.status.success.fg} strokeWidth={2.4} />
          </View>
          <Text variant="title" color={colors.text.primary} align="center">
            {`Sent ${amount} ${token}`}
          </Text>
          <Text variant="body" color={colors.text.secondary} align="center">
            {`To ${short(to)} on Solana ${NETWORK}`}
          </Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      header={<AppHeader title="Send" />}
      footer={<Button label="Review and send" trailingIcon="forward" disabled={!ready} onPress={() => { Keyboard.dismiss(); setStage('review'); setReview(true); }} />}
    >
      <View style={styles.body}>
        <ChipGroup equal options={TOKENS} value={token} onChange={(t) => { setToken(t); setAmount(''); }} />

        {/* Recipient */}
        <View style={styles.group}>
          <Text variant="bodyMedium" nativeID="toLabel">To</Text>
          <Animated.View style={[styles.field, toError && styles.fieldError, toShake.style]}>
            <Icon name="search" color={colors.text.secondary} />
            <TextInput
              value={to}
              onChangeText={setTo}
              placeholder="Solana wallet address"
              placeholderTextColor={colors.text.muted}
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Recipient wallet address"
              accessibilityLabelledBy="toLabel"
              style={styles.input}
            />
          </Animated.View>
          {toError ? <Text variant="caption" color={colors.status.error.fg}>{toError}</Text> : null}
        </View>

        {/* Amount */}
        <View style={styles.group}>
          <Text variant="bodyMedium" nativeID="amountLabel">Amount</Text>
          <Animated.View style={[styles.amountRow, over && styles.fieldError, amountShake.style]}>
            <View style={styles.tokenPill}>
              <Image source={token === 'USDC' ? logos.usdc : logos.solana} style={styles.tokenLogo} accessible={false} />
              <Text variant="bodySemibold">{token}</Text>
            </View>
            <TextInput
              value={amount}
              onChangeText={onAmount}
              placeholder="0.00"
              placeholderTextColor={colors.text.muted}
              keyboardType="decimal-pad"
              accessibilityLabel={`Amount in ${token}`}
              accessibilityLabelledBy="amountLabel"
              style={styles.amountInput}
            />
            <Touchable onPress={() => setAmount(maxAmount)} hitSlop={MAX_SLOP} accessibilityRole="button" accessibilityLabel={`Use maximum, ${maxAmount} ${token}`} style={styles.max}>
              <Text variant="captionMedium">Max</Text>
            </Touchable>
          </Animated.View>
          <View style={styles.amountMeta}>
            <Text variant="caption" color={over ? colors.status.error.fg : colors.text.secondary}>
              {over ? 'More than your available balance' : `Available: ${floorTokenAmount(available, digits)} ${token}`}
            </Text>
            {value > 0 && inr !== null && <Text variant="caption" tone="secondary">≈ {formatINR(Math.round(inr))}</Text>}
          </View>
        </View>

        {/* Note */}
        <View style={styles.group}>
          <Text variant="bodyMedium">Note (optional)</Text>
          <View style={styles.field}>
            <Icon name="edit" color={colors.text.secondary} />
            <TextInput
              value={note}
              onChangeText={(t) => setNote(t.slice(0, NOTE_MAX))}
              placeholder="E.g. Lunch, Rent, Gift"
              placeholderTextColor={colors.text.muted}
              accessibilityLabel="Note, optional"
              style={styles.input}
            />
            <Text variant="caption" tone="secondary">{note.length}/{NOTE_MAX}</Text>
          </View>
        </View>

        <Card tone="muted" padded={false} style={styles.fee}>
          {/* The network is stated before review, next to the fee it charges. */}
          <DetailRow label="Network" value={`Solana ${NETWORK.toLowerCase()}`} />
          <DetailRow label="Network fee (est.)" value={`${NETWORK_FEE_SOL.toFixed(6)} SOL`} sub={token === 'SOL' ? 'Kept back from Max' : 'Paid in SOL'} />
        </Card>
        {sendError ? (
          <Text variant="caption" color={colors.status.error.fg} align="center">
            {sendError}
          </Text>
        ) : null}
      </View>

      {/* Review transfer sheet (screen 34) */}
      <ReviewTransferSheet
        visible={review}
        onClose={() => stage !== 'sending' && setReview(false)}
        onConfirm={send}
        amount={amount}
        token={token}
        recipient={short(to)}
        networkFee={`${NETWORK_FEE_SOL.toFixed(6)} SOL`}
        loading={stage === 'sending'}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.xl, paddingTop: space.xs },
  group: { gap: space.xs },
  flex: { flex: 1 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: layout.buttonHeight + 4,
    paddingHorizontal: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.card,
  },
  fieldError: { borderColor: colors.status.error.fg },
  input: { flex: 1, minWidth: 0, ...type.body, fontFamily: fonts.regular, color: colors.text.primary, paddingVertical: space.sm, ...inputReset },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.xs,
    paddingRight: space.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.card,
  },
  tokenPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
    height: layout.buttonHeight - 6,
    borderRadius: radius.md,
    backgroundColor: colors.cardMuted,
  },
  tokenLogo: { width: 26, height: 26 },
  amountInput: { flex: 1, minWidth: 0, ...type.amountL, color: colors.text.primary, paddingVertical: space.xs, ...inputReset },
  // Neutral like the token pill: green means a status (success), and Max isn't one.
  max: { paddingHorizontal: space.sm, minHeight: 32, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.cardMuted },
  amountMeta: { flexDirection: 'row', justifyContent: 'space-between' },
  fee: { paddingHorizontal: space.md, paddingVertical: space.xs },
  sep: { paddingVertical: space.xs },
  sentContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: space.xl,
  },
  sentHero: {
    alignItems: 'center',
    gap: space.md,
  },
  sentDisc: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.status.success.bg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
  sentActions: {
    gap: space.sm,
  },
});
