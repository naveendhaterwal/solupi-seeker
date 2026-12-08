import { StyleSheet, View } from 'react-native';
import { colors, radius } from '@/theme';
import { Icon } from '../primitives/Icon';
import { Touchable } from '../primitives/Touchable';

/** 48px input-matching button beside the search field; dot shows active filters. */
export function FilterButton({ onPress, active }: { onPress?: () => void; active?: boolean }) {
  return (
    <Touchable onPress={onPress} accessibilityLabel={active ? 'Filters, active' : 'Filters'} style={styles.base}>
      <Icon name="filter" color={colors.text.primary} />
      {active && <View style={styles.dot} />}
    </Touchable>
  );
}

const styles = StyleSheet.create({
  base: {
    width: 48,
    height: 48,
    borderRadius: radius.input,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { position: 'absolute', top: 10, right: 10, width: 8, height: 8, borderRadius: radius.pill, backgroundColor: colors.action.primary },
});
