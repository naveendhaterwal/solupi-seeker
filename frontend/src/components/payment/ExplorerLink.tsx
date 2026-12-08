import { StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { colors, layout, logos, radius, space } from '@/theme';
import { openExplorer } from '@/lib/explorer';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';

/** The one "View on Solana Explorer" row, used wherever on-chain proof is offered. */
export function ExplorerLink({ url, label = 'View on Solana Explorer' }: { url: string; label?: string }) {
  return (
    <Touchable onPress={() => openExplorer(url)} accessibilityRole="link" accessibilityLabel={label} accessibilityHint="Opens in your browser" style={styles.row}>
      <Image source={logos.solana} style={styles.logo} accessible={false} />
      <Text variant="bodyLMedium" style={styles.flex}>{label}</Text>
      <Icon name="external" color={colors.text.secondary} />
    </Touchable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.hero,
    backgroundColor: colors.cardMuted,
  },
  logo: { width: layout.avatar, height: layout.avatar },
  flex: { flex: 1 },
});
