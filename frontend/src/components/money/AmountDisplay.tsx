import { StyleSheet, View } from 'react-native';
import { space, type TypeVariant } from '@/theme';
import { formatINR, formatUSDC } from '@/lib/format';
import { Text } from '../primitives/Text';

type Props = {
  inr: number;
  usdc?: number;
  rate?: number;
  /** Lead label ("Amount paid"). */
  label?: string;
  size?: 'xl' | 'l';
  align?: 'center' | 'left';
};

/** ₹ amount as hero, USDC and rate stepping down beneath it. */
export function AmountDisplay({ inr, usdc, rate, label, size = 'xl', align = 'center' }: Props) {
  const variant: TypeVariant = size === 'xl' ? 'amountXL' : 'amountL';
  const a = align === 'center' ? 'center' : 'left';
  return (
    <View style={[styles.wrap, align === 'center' && styles.center]} accessible accessibilityLabel={`${formatINR(inr)}${usdc ? `, ${formatUSDC(usdc)}` : ''}`}>
      {label ? <Text variant="body" tone="secondary" align={a}>{label}</Text> : null}
      <Text variant={variant} align={a}>{formatINR(inr)}</Text>
      {usdc !== undefined && <Text variant="bodyLMedium" align={a}>{formatUSDC(usdc)}</Text>}
      {rate !== undefined && <Text variant="caption" tone="secondary" align={a}>1 USDC = ₹{rate.toFixed(2)}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xxs },
  center: { alignItems: 'center' },
});
