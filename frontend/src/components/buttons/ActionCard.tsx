import { StyleSheet, View } from 'react-native';
import { colors, radius, space, type IconName } from '@/theme';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';

type Item = { icon: IconName; label: string; onPress?: () => void };

/** Row of equal cards: Share, Download, View on explorer, Report issue. */
export function ActionCards({ items }: { items: Item[] }) {
  return (
    <View style={styles.row}>
      {items.map((it) => (
        <Touchable key={it.label} onPress={it.onPress} accessibilityLabel={it.label} style={styles.card}>
          <Icon name={it.icon} size="lg" />
          <Text variant="caption" align="center">{it.label}</Text>
        </Touchable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm },
  card: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    paddingVertical: space.md,
    paddingHorizontal: space.xs,
    borderRadius: radius.tile,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
});
