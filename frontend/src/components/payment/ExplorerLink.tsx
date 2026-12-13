import { StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { colors, layout, logos, radius, space } from '@/theme';
import { openExplorer } from '@/lib/explorer';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';

/**
 * The one "View on Solana Explorer" link, used wherever on-chain proof is offered.
 * row: a full-width tile with the Solana mark · inline: a small text link inside a card (payment steps).
 */
export function ExplorerLink({ url, label = 'View on Solana Explorer', variant = 'row' }: { url: string; label?: string; variant?: 'row' | 'inline' }) {
  if (variant === 'inline') {
    return (
      <Touchable onPress={() => openExplorer(url)} feedback="opacity" accessibilityRole="link" accessibilityLabel={label} accessibilityHint="Opens in your browser" style={styles.inline}>
        <Text variant="captionMedium">{label}</Text>
        <Icon name="external" size="sm" />
      </Touchable>
    );
  }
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
  inline: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: space.xxs, minHeight: layout.touch },
});
