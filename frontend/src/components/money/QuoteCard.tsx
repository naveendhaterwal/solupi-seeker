import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { colors, layout, logos, radius, space } from '@/theme';
import { formatUSDC } from '@/lib/format';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';

type Props = {
  usdc: number;
  rate: number;
  label?: string;
  onSwap?: () => void;
};

/** "You pay 11.18 USDC, 1 USDC = ₹89.45": the conversion panel under every ₹ amount. */
export function QuoteCard({ usdc, rate, label = 'You pay', onSwap }: Props) {
  return (
    <View style={styles.card} accessible accessibilityLabel={`${label} ${formatUSDC(usdc)}. 1 USDC equals ₹${rate.toFixed(2)}`}>
      <Image source={logos.usdc} style={styles.logo} accessible={false} />
      <View style={styles.text}>
        <Text variant="caption" tone="secondary">{label}</Text>
        <Text variant="section">{formatUSDC(usdc)}</Text>
        <Text variant="caption" tone="secondary">1 USDC = ₹{rate.toFixed(2)}</Text>
      </View>
      <Touchable onPress={onSwap} feedback="opacity" accessibilityLabel="Change currency" hitSlop={10} disabled={!onSwap}>
        <Icon name="swap" color={colors.text.primary} />
      </Touchable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.card,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  logo: { width: layout.avatarLg, height: layout.avatarLg },
  text: { flex: 1, gap: 2 },
});
