import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { colors, layout, logos, radius, space } from '@/theme';
import { formatUSDC } from '@/lib/format';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';

type Props = { wallet: string; balance: number; label?: string; onPress?: () => void };

/** "Paying from · Solana Wallet · 1,284.52 USDC ›" */
export function PayFromRow({ wallet, balance, label = 'Paying from', onPress }: Props) {
  return (
    <Touchable onPress={onPress} disabled={!onPress} feedback="highlight" accessibilityLabel={`${label} ${wallet}, ${formatUSDC(balance)} available`} style={styles.row}>
      <Image source={logos.solana} style={styles.logo} accessible={false} />
      <View style={styles.main}>
        <Text variant="caption" tone="secondary">{label}</Text>
        <Text variant="bodyLMedium" numberOfLines={1}>{wallet}</Text>
        <Text variant="caption" tone="secondary">{formatUSDC(balance)} available</Text>
      </View>
      {onPress && <Icon name="chevronRight" color={colors.text.secondary} />}
    </Touchable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, paddingHorizontal: space.xxs, borderRadius: radius.lg },
  logo: { width: layout.avatarLg, height: layout.avatarLg },
  main: { flex: 1 },
});
