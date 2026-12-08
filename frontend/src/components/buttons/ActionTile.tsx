import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, layout, radius, space, type IconName } from '@/theme';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';

type Props = {
  icon: IconName;
  label: string;
  onPress?: () => void;
  /** Only the core action (Scan & Pay) is filled primary; everything else is card surface. */
  primary?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** One quick-action shape for the whole app (Home, Wallet): icon tile with a label beneath. */
export function ActionTile({ icon, label, onPress, primary, style }: Props) {
  return (
    <Touchable onPress={onPress} accessibilityLabel={label} style={[styles.wrap, style]}>
      <View style={[styles.tile, primary ? styles.primary : styles.soft]}>
        <Icon name={icon} size="lg" color={primary ? colors.action.onPrimary : colors.text.primary} />
      </View>
      <Text variant="captionMedium" align="center" numberOfLines={1}>
        {label}
      </Text>
    </Touchable>
  );
}

const TILE = layout.avatarLg + space.xs;

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', gap: space.xs },
  tile: { width: TILE, height: TILE, borderRadius: radius.tile, alignItems: 'center', justifyContent: 'center' },
  soft: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.hairline },
  primary: { backgroundColor: colors.action.primary },
});
