import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, layout, palette, radius, space, type IconName } from '@/theme';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';

type Kind = 'primary' | 'secondary' | 'ghost' | 'destructive';

type Props = {
  label: string;
  onPress?: () => void;
  kind?: Kind;
  icon?: IconName;
  trailingIcon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  size?: 'lg' | 'md';
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

const look: Record<Kind, { bg: string; fg: string; borderColor?: string }> = {
  primary: { bg: colors.action.primary, fg: colors.action.onPrimary },
  secondary: { bg: colors.raised, fg: colors.action.onSecondary, borderColor: palette.borderSecondary },
  ghost: { bg: 'transparent', fg: colors.text.primary },
  destructive: { bg: 'transparent', fg: colors.status.error.fg, borderColor: colors.status.error.fg },
};

/** One button, four kinds. Pill-shaped per Phase 2 design spec. */
export function Button({ label, onPress, kind = 'primary', icon, trailingIcon, disabled, loading, size = 'lg', style, accessibilityLabel }: Props) {
  const inactive = disabled || loading;
  const { bg, fg, borderColor } =
    disabled && kind === 'primary'
      ? { bg: colors.action.primaryDisabled, fg: colors.action.onPrimaryDisabled, borderColor: undefined }
      : look[kind];

  return (
    <Touchable
      onPress={onPress}
      disabled={inactive}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      style={[
        styles.base,
        {
          backgroundColor: bg,
          borderWidth: borderColor ? 1 : 0,
          borderColor: borderColor ?? 'transparent',
          height: size === 'lg' ? layout.buttonHeight : layout.buttonHeightSm,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {icon && <Icon name={icon} color={fg} />}
          <Text variant="button" color={fg} numberOfLines={1}>
            {label}
          </Text>
          {trailingIcon && <Icon name={trailingIcon} color={fg} />}
        </View>
      )}
    </Touchable>
  );
}

export const PrimaryButton = (p: Omit<Props, 'kind'>) => <Button {...p} kind="primary" />;
export const SecondaryButton = (p: Omit<Props, 'kind'>) => <Button {...p} kind="secondary" />;

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xl,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
