import { StyleSheet } from 'react-native';
import { colors, layout, space, type IconName } from '@/theme';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';

type Props = {
  label: string;
  onPress?: () => void;
  trailingIcon?: IconName;
  tone?: 'primary' | 'secondary' | 'link';
};

/** "See all ›", "Skip", "Done": text-only actions with a full touch target. */
export function TextButton({ label, onPress, trailingIcon, tone = 'secondary' }: Props) {
  const color = tone === 'link' ? colors.text.link : colors.text[tone];
  return (
    <Touchable onPress={onPress} feedback="opacity" accessibilityLabel={label} style={styles.base}>
      <Text variant="bodyMedium" color={color}>{label}</Text>
      {trailingIcon && <Icon name={trailingIcon} size="sm" color={color} />}
    </Touchable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: layout.touch, flexDirection: 'row', alignItems: 'center', gap: space.xxs },
});
