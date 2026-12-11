import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Button, HelpSheet, Icon, NumericKeypad, PayWithSheet, RateInfoSheet, TokenMark, applyBackspace, applyKey, Screen, Text, Touchable, useToast } from '@/components';
import { NETWORK } from '@/data/mock';
import { calculateFeeInr, formatCryptoEquivalent, formatNumber, formatRate, formatTokenAmount } from '@/lib/format';
import { useAppState, useIdentity } from '@/state/AppState';
import { defaultPayKey, estimateTokensOwed, payableTokens, useSeeker, useTestFunds, useTokens } from '@/wallet';
import { colors, fonts, layout, radius, space, type } from '@/theme';

const MAX_INR = 100000;
const TOKEN_LOGO = 22;

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { rate, wallet, draft, dispatch } = useAppState();
  const me = useIdentity();
  const toast = useToast();

  const [amountStr, setAmountStr] = useState<string>('');
  // null until the user picks: until then the screen follows the token worth the most (see defaultPayKey).
  const [pickedToken, setPickedToken] = useState<string | null>(null);
  const [payWithSheetOpen, setPayWithSheetOpen] = useState(false);
  const [helpSheetOpen, setHelpSheetOpen] = useState(false);
  const [rateSheetOpen, setRateSheetOpen] = useState(false);

  const amountNum = parseFloat(amountStr) || 0;
  const isZero = amountNum <= 0;

  // Same rule as the backend quote: 0.5%, minimum ₹1.
  const feeInr = calculateFeeInr(amountNum);
  // Any token the wallet holds and the desk can take: SOL, USDC, and the devnet BONK / JUP / SKR stand-ins.
  // Prices are CoinGecko's, through /api/prices. Never a constant: 0 means "unknown".
  const { tokens, loaded, refresh } = useTokens();
  const options = payableTokens(tokens);
  const selectedKey = pickedToken ?? defaultPayKey(options);
  const selected = options.find((o) => o.key === selectedKey);
  const symbol = selected?.symbol ?? selectedKey;
  const tokenRate = selectedKey === 'USDC' ? rate : (selected?.token.inrPrice ?? 0);
  const usdcOwed = Number(formatCryptoEquivalent(amountNum, feeInr, rate, 'USDC'));
  // Seeker owners pay no swap fee (the server decides; this only keeps the estimate honest).
  const seeker = useSeeker(wallet.address);
  const owed = selectedKey === 'USDC' ? usdcOwed : estimateTokensOwed(usdcOwed, rate, tokenRate, symbol, seeker.hasSgt === true);
  const cryptoEquivalent = selectedKey === 'USDC' ? usdcOwed.toFixed(2) : formatTokenAmount(owed, tokenRate >= 100 ? 4 : tokenRate >= 1 ? 2 : 0);
  const priceKnown = tokenRate > 0 && rate > 0;

  // A new devnet wallet holds nothing: the chip that would send them to Receive airdrops test funds in place.
  const walletEmpty = loaded && options.every((o) => o.token.amount === 0);
  const offerTestFunds = NETWORK === 'Devnet' && walletEmpty;
  const { funding, getTestFunds } = useTestFunds(wallet.address);
  const fundWallet = async () => {
    const res = await getTestFunds();
    if (res.ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      toast.show('Test funds on the way: SOL, BONK, JUP, SKR and USDC');
      // The airdrop lands in about a second; poll once it has had time to confirm.
      setTimeout(() => void refresh(), 1500);
    } else {
      toast.show(res.message, 'alert');
    }
  };

  function handleKey(k: string) {
    const next = applyKey(amountStr, k);
    if (next === amountStr) return;
    const parsed = parseFloat(next);
    if (!isNaN(parsed) && parsed > MAX_INR) return;
    setAmountStr(next);
  }

  function handleBackspace() {
    setAmountStr((prev) => applyBackspace(prev));
  }

  function handlePayPress() {
    if (isZero) return;
    dispatch({ type: 'setAmount', amountInr: amountNum });
    if (draft?.party) {
      router.push({ pathname: '/pay/confirm' as any, params: { token: selectedKey } });
    } else {
      router.push({ pathname: '/pay/to' as any, params: { amount: amountNum.toString(), token: selectedKey } });
    }
  }

  const formattedAmount = isZero ? '0' : amountStr.includes('.') ? amountStr : formatNumber(amountNum);

  return (
    <Screen edges={['top']} scroll={false} contentStyle={styles.screenContent}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <Touchable
          onPress={() => setPayWithSheetOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`Pay with ${symbol}. Tap to pay with another token`}
          style={styles.tokenSelector}
        >
          {selected ? <TokenMark token={selected} size={TOKEN_LOGO} /> : <Avatar size={TOKEN_LOGO} initials={symbol.slice(0, 2)} />}
          <Text variant="label" color={colors.text.primary} style={styles.tokenSelectorText}>
            {`Pay with ${symbol}`}
          </Text>
          <Icon name="chevronDown" size={16} color={colors.text.secondary} />
        </Touchable>

        <View style={styles.topRight}>
          <Touchable
            onPress={() => setHelpSheetOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Help and FAQs"
            style={styles.topDisc}
          >
            <Icon name="help" size={20} color={colors.text.primary} />
          </Touchable>

          <Touchable
            onPress={() => router.push('/profile')}
            accessibilityRole="button"
            accessibilityLabel="Profile"
            style={styles.avatarDisc}
          >
            <Text variant="captionStrong" color={colors.text.primary}>
              {me.initials}
            </Text>
          </Touchable>
        </View>
      </View>

      {/* Chips Row */}
      <View style={styles.chipsRow}>
        {offerTestFunds ? (
          <Touchable
            onPress={() => void fundWallet()}
            disabled={funding}
            accessibilityRole="button"
            accessibilityLabel="Get free devnet test funds"
            accessibilityState={{ busy: funding }}
            style={[styles.chip, styles.chipAccent]}
          >
            <Icon name="airdrop" size={16} color={colors.selected.fg} />
            <Text variant="captionMedium" color={colors.selected.fg}>
              {funding ? 'Sending test funds…' : 'Get test funds'}
            </Text>
          </Touchable>
        ) : (
          <Touchable
            onPress={() => router.push('/wallet/receive')}
            accessibilityRole="button"
            accessibilityLabel="Add crypto"
            style={styles.chip}
          >
            <Icon name="add" size={16} color={colors.text.primary} />
            <Text variant="captionMedium" color={colors.text.primary}>
              Add crypto
            </Text>
          </Touchable>
        )}

        <Touchable
          onPress={() => setRateSheetOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Exchange rate info"
          style={styles.chip}
        >
          <Icon name="card" size={16} color={colors.text.primary} />
          <Text variant="captionMedium" color={colors.text.primary}>
            {formatRate(symbol, tokenRate)}
          </Text>
        </Touchable>
      </View>

      {/* Amount Hero */}
      <View style={styles.amountContainer}>
        <Text style={styles.amountText} accessibilityLabel={`Amount: ${formattedAmount} rupees`}>
          {`₹${formattedAmount}`}
        </Text>
        <Text variant="bodySMedium" color={colors.text.secondary} align="center" style={styles.subline}>
          {isZero
            ? draft?.party
              ? `Enter the amount for ${draft.party.name}`
              : 'Enter an amount to pay'
            : priceKnown
              ? `≈ ${cryptoEquivalent} ${symbol}, including the fee`
              : `${symbol} price unavailable, shown on the next step`}
        </Text>
      </View>

      {/* Keypad */}
      <View style={styles.keypadWrapper}>
        <NumericKeypad onKey={handleKey} onBackspace={handleBackspace} allowDecimal={true} />
      </View>

      {/* Action Pills */}
      <View style={[styles.pillsRow, { marginBottom: Math.max(insets.bottom, space.xs) }]}>
        <Touchable
          onPress={() => router.push('/wallet/receive')}
          accessibilityRole="button"
          accessibilityLabel="Receive"
          style={styles.receivePill}
        >
          <Text variant="button" color={colors.text.primary}>
            Receive
          </Text>
        </Touchable>

        <Button
          label="Pay"
          commit
          onPress={handlePayPress}
          disabled={isZero}
          accessibilityLabel={isZero ? 'Pay' : `Pay ₹${formattedAmount}`}
          style={styles.payPill}
        />
      </View>

      <PayWithSheet
        visible={payWithSheetOpen}
        onClose={() => setPayWithSheetOpen(false)}
        options={options}
        selectedKey={selectedKey}
        onSelect={setPickedToken}
      />

      {/* Help Sheet with 3 FAQs (screens 25, 38, 39, 40) */}
      <HelpSheet visible={helpSheetOpen} onClose={() => setHelpSheetOpen(false)} />

      {/* Rate Info Sheet (screen 26) */}
      <RateInfoSheet visible={rateSheetOpen} onClose={() => setRateSheetOpen(false)} rate={rate} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  screenContent: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingTop: space.xs,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: layout.headerHeight,
  },
  tokenSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingVertical: space.xxs,
  },
  tokenSelectorText: {
    fontFamily: fonts.medium,
  },
  topRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  topDisc: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.navDisc,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarDisc: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.navDisc,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginTop: space.xs,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    backgroundColor: colors.chip,
    paddingHorizontal: space.md,
    height: layout.chipHeightSm,
    borderRadius: radius.pill,
  },
  chipAccent: {
    backgroundColor: colors.selected.bg,
    borderWidth: 1,
    borderColor: colors.selected.border,
  },
  amountContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space.xl,
  },
  amountText: {
    fontSize: type.amountHero.fontSize,
    lineHeight: type.amountHero.lineHeight,
    fontFamily: type.amountHero.fontFamily,
    color: colors.text.primary,
    textAlign: 'center',
  },
  subline: {
    marginTop: space.xs,
  },
  keypadWrapper: {
    width: '100%',
    paddingVertical: space.xs,
  },
  pillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingTop: space.xs,
  },
  receivePill: {
    flex: 1,
    height: layout.buttonHeight,
    borderRadius: radius.pill,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payPill: { flex: 1 },
});
