import { StyleSheet } from 'react-native';
import { colors, layout, radius, type IconName } from '@/theme';
import { Icon } from '../primitives/Icon';
import { Touchable } from '../primitives/Touchable';

type Props = {
  icon: IconName;
  label: string;
  onPress?: () => void;
  /** soft: card circle (headers) · dark: on camera/dark surfaces · plain: no fill */
  tone?: 'soft' | 'dark' | 'plain';
  size?: number;
};

/** 44px circle with card fill and hairline (see mockups). */
export function IconButton({ icon, label, onPress, tone = 'soft', size = layout.iconButton }: Props) {
  return (
    <Touchable
      onPress={onPress}
      accessibilityLabel={label}
      hitSlop={Math.max(0, (layout.touch - size) / 2)}
      style={[
        styles.base,
        { width: size, height: size },
        tone === 'soft' && styles.soft,
        tone === 'dark' && styles.dark,
      ]}
    >
      <Icon name={icon} color={tone === 'dark' ? colors.text.onDark : colors.text.primary} />
    </Touchable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  soft: {
    backgroundColor: colors.card,
    borderWidth: layout.hairline,
    borderColor: colors.hairline,
  },
  dark: {
    backgroundColor: colors.scanner.chip,
    borderWidth: layout.hairline,
    borderColor: colors.hairline,
  },
});
