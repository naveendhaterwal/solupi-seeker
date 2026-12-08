import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { colors, layout, space } from '@/theme';
import { formatINR } from '@/lib/format';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';
import { Avatar } from '../primitives/Avatar';

type Props = {
  symbol: string;
  name: string;
  logo: any;
  amount: string;
  inr?: number;
  change24h?: number | null;
  hideBalance?: boolean;
  onPress?: () => void;
};

/**
 * Token row (screen 48):
 * Logo · Name & amount · ₹ value & 24h change (green / red / grey).
 */
export function TokenRow({
  symbol,
  name,
  logo,
  amount,
  inr,
  change24h,
  hideBalance,
  onPress,
}: Props) {
  // Judge the sign after rounding: -0.04% shows as 0.0%, so it must be neutral, not red.
  const pct = change24h == null ? null : Math.round(change24h * 10) / 10;
  const changeFormatted = pct == null ? '—' : pct > 0 ? `+${pct.toFixed(1)}%` : `${pct.toFixed(1)}%`;

  const changeColor =
    pct == null || pct === 0 ? colors.text.secondary : pct > 0 ? colors.status.success.fg : colors.status.error.fg;

  const displayAmount = hideBalance ? '••••' : amount;
  const displayInr = hideBalance
    ? '••••'
    : inr !== undefined
      ? formatINR(inr)
      : '—';

  return (
    <Touchable
      onPress={onPress}
      disabled={!onPress}
      feedback="highlight"
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${displayAmount}, value ${displayInr}, change ${changeFormatted}`}
      style={styles.row}
    >
      {logo ? <Image source={logo} style={styles.logo} accessible={false} /> : <Avatar size={layout.avatar + 4} initials={symbol.slice(0, 2)} />}
      <View style={styles.main}>
        <Text variant="bodyLMedium" numberOfLines={1}>
          {name}
        </Text>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {displayAmount}
        </Text>
      </View>
      <View style={styles.end}>
        <Text variant="bodyLMedium" style={styles.rightAlign}>
          {displayInr}
        </Text>
        <Text variant="caption" style={[{ color: changeColor }, styles.rightAlign]}>
          {changeFormatted}
        </Text>
      </View>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.sm,
    minHeight: layout.rowMinHeight,
  },
  logo: {
    width: layout.avatar + 4,
    height: layout.avatar + 4,
    borderRadius: (layout.avatar + 4) / 2,
  },
  main: {
    flex: 1,
    gap: 2,
  },
  end: {
    alignItems: 'flex-end',
    gap: 2,
  },
  rightAlign: {
    textAlign: 'right',
  },
});
