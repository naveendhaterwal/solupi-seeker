import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomSheet, HelpSheet, Icon, NumericKeypad, RateInfoSheet, applyBackspace, applyKey, Screen, Text, Touchable } from '@/components';
import { floorTokenAmount, formatCryptoEquivalent, formatNumber } from '@/lib/format';
import { useAppState, useIdentity } from '@/state/AppState';
import { useTokens } from '@/wallet';
import { colors, fonts, layout, radius, space, tokenLogos, type } from '@/theme';

const MAX_INR = 100000;

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { rate, usdc, sol, draft, dispatch } = useAppState();
  const me = useIdentity();

  const [amountStr, setAmountStr] = useState<string>('');
  const [selectedToken, setSelectedToken] = useState<'USDC' | 'SOL'>('USDC');
  const [payWithSheetOpen, setPayWithSheetOpen] = useState(false);
  const [helpSheetOpen, setHelpSheetOpen] = useState(false);
  const [rateSheetOpen, setRateSheetOpen] = useState(false);

  const amountNum = parseFloat(amountStr) || 0;
  const isZero = amountNum <= 0;

  // 0.5% fee calculation (minimum ₹1.00)
  const feeInr = Math.max(Number((amountNum * 0.005).toFixed(2)), 1.0);
  // ₹ per SOL from the live price feed (/api/prices via useTokens). Never a constant: 0 means "unknown".
  const { tokens } = useTokens();
  const solRate = tokens.find((t) => t.symbol === 'SOL')?.inrPrice ?? 0;
  const effectiveRate = selectedToken === 'USDC' ? rate : solRate;
  // SOL mirrors the backend: USDC owed (rounded up to the cent) → SOL at the live price + the 0.5% swap fee, rounded up.
  const usdcOwed = Number(formatCryptoEquivalent(amountNum, feeInr, rate, 'USDC'));
  const cryptoEquivalent =
    selectedToken === 'USDC'
      ? formatCryptoEquivalent(amountNum, feeInr, rate, 'USDC')
      : (Math.ceil(((usdcOwed * rate) / solRate) * 1.005 * 1e4) / 1e4).toFixed(4);
  const priceKnown = effectiveRate > 0 && rate > 0;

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
      router.push({ pathname: '/pay/confirm' as any, params: { token: selectedToken } });
    } else {
      router.push({ pathname: '/pay/to' as any, params: { amount: amountNum.toString(), token: selectedToken } });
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
          accessibilityLabel={`Pay with ${selectedToken}. Tap to change token`}
          style={styles.tokenSelector}
        >
          <Image
            source={selectedToken === 'USDC' ? tokenLogos.usdc : tokenLogos.sol}
            style={styles.tokenLogo}
          />
          <Text variant="label" color={colors.text.primary} style={styles.tokenSelectorText}>
            {`Pay with ${selectedToken}`}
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

        <Touchable
          onPress={() => setRateSheetOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Exchange rate info"
          style={styles.chip}
        >
          <Icon name="card" size={16} color={colors.text.primary} />
          <Text variant="captionMedium" color={colors.text.primary}>
            {selectedToken === 'USDC'
              ? rate > 0 ? `1 USDC = ₹${rate.toFixed(2)}` : '1 USDC = —'
              : solRate > 0 ? `1 SOL = ₹${solRate.toLocaleString('en-IN', { maximumFractionDigits: 0 })}` : '1 SOL = —'}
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
              ? `≈ ${cryptoEquivalent} ${selectedToken}, including the 0.5% fee`
              : `${selectedToken} price unavailable, shown on the next step`}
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

        <Touchable
          onPress={isZero ? undefined : handlePayPress}
          disabled={isZero}
          accessibilityRole="button"
          accessibilityState={{ disabled: isZero }}
          accessibilityLabel={`Pay ${isZero ? '' : `₹${formattedAmount}`}`}
          style={[styles.payPill, isZero ? styles.payPillDisabled : styles.payPillActive]}
        >
          <Text
            variant="button"
            color={isZero ? colors.disabledLabel : colors.action.onPrimary}
          >
            Pay
          </Text>
        </Touchable>
      </View>

      {/* Pay with sheet */}
      <BottomSheet
        visible={payWithSheetOpen}
        onClose={() => setPayWithSheetOpen(false)}
        title="Pay with"
      >
        <View style={styles.sheetContent}>
          <Touchable
            onPress={() => {
              setSelectedToken('USDC');
              setPayWithSheetOpen(false);
            }}
            accessibilityRole="button"
            accessibilityLabel={`USD Coin, ${floorTokenAmount(usdc, 2)} USDC`}
            style={[styles.tokenOption, selectedToken === 'USDC' && styles.tokenOptionSelected]}
          >
            <Image source={tokenLogos.usdc} style={styles.sheetTokenLogo} />
            <View style={styles.tokenMeta}>
              <Text variant="bodySemibold" color={colors.text.primary}>USD Coin</Text>
              <Text variant="caption" color={colors.text.secondary}>{`${floorTokenAmount(usdc, 2)} USDC`}</Text>
            </View>
            {selectedToken === 'USDC' && <Icon name="check" size={20} color={colors.selected.fg} />}
          </Touchable>

          <Touchable
            onPress={() => {
              setSelectedToken('SOL');
              setPayWithSheetOpen(false);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Solana, ${floorTokenAmount(sol, 4)} SOL`}
            style={[styles.tokenOption, selectedToken === 'SOL' && styles.tokenOptionSelected]}
          >
            <Image source={tokenLogos.sol} style={styles.sheetTokenLogo} />
            <View style={styles.tokenMeta}>
              <Text variant="bodySemibold" color={colors.text.primary}>Solana</Text>
              <Text variant="caption" color={colors.text.secondary}>{`${floorTokenAmount(sol, 4)} SOL`}</Text>
            </View>
            {selectedToken === 'SOL' && <Icon name="check" size={20} color={colors.selected.fg} />}
          </Touchable>
        </View>
      </BottomSheet>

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
  tokenLogo: {
    width: 22,
    height: 22,
    borderRadius: 11,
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
  payPill: {
    flex: 1,
    height: layout.buttonHeight,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payPillActive: {
    backgroundColor: colors.action.primary,
  },
  payPillDisabled: {
    backgroundColor: colors.disabled,
  },
  sheetContent: {
    paddingVertical: space.md,
    gap: space.md,
  },
  tokenOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: space.md,
    borderRadius: radius.row,
    backgroundColor: colors.card,
    gap: space.md,
  },
  tokenOptionSelected: {
    borderWidth: 1,
    borderColor: colors.selected.border,
    backgroundColor: colors.selected.bg,
  },
  tokenOptionDisabled: {
    opacity: 0.6,
  },
  sheetTokenLogo: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  tokenMeta: {
    flex: 1,
    gap: space.xxs,
  },
  faqItem: {
    gap: space.xxs,
    paddingVertical: space.xs,
  },
});
