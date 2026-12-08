import * as Haptics from 'expo-haptics';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, layout, motion, palette, radius, space, type IconName } from '@/theme';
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
  /**
   * The press that moves money (Pay, Approve). Primary only, at most one per screen.
   * The face sits on a darker edge and sinks onto it when pressed (CRED-style plunk),
   * with a Medium haptic on press-in. Disabled or loading, the face fills the full height with no edge.
   * Either way the outer box equals a normal button's, so it lines up with its neighbours.
   */
  commit?: boolean;
};

const look: Record<Kind, { bg: string; fg: string; borderColor?: string }> = {
  primary: { bg: colors.action.primary, fg: colors.action.onPrimary },
  secondary: { bg: colors.raised, fg: colors.action.onSecondary, borderColor: palette.borderSecondary },
  ghost: { bg: 'transparent', fg: colors.text.primary },
  destructive: { bg: 'transparent', fg: colors.status.error.fg, borderColor: colors.status.error.fg },
};

/** One button, four kinds. Pill-shaped per Phase 2 design spec. */
export function Button({ label, onPress, kind = 'primary', icon, trailingIcon, disabled, loading, size = 'lg', style, accessibilityLabel, commit }: Props) {
  const inactive = disabled || loading;
  const { bg, fg, borderColor } =
    disabled && kind === 'primary'
      ? { bg: colors.action.primaryDisabled, fg: colors.action.onPrimaryDisabled, borderColor: undefined }
      : look[kind];

  const height = size === 'lg' ? layout.buttonHeight : layout.buttonHeightSm;
  const content = loading ? (
    <ActivityIndicator color={fg} />
  ) : (
    <View style={styles.row}>
      {icon && <Icon name={icon} color={fg} />}
      <Text variant="button" color={fg} numberOfLines={1}>
        {label}
      </Text>
      {trailingIcon && <Icon name={trailingIcon} color={fg} />}
    </View>
  );

  if (commit && kind === 'primary') {
    const depth = motion.distance.plunk;
    return (
      // Same outer height as a normal button, so swapping one in moves nothing on the screen.
      <View style={[{ height }, style]}>
        {!inactive && <View style={[styles.edge, { top: depth }]} />}
        <Touchable
          feedback="plunk"
          onPress={onPress}
          onPressIn={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
          }}
          disabled={inactive}
          // The edge strip below the face is still part of the button.
          hitSlop={{ top: space.xs, left: space.xs, right: space.xs, bottom: depth + space.xs }}
          accessibilityLabel={accessibilityLabel ?? label}
          accessibilityState={{ disabled: !!inactive, busy: !!loading }}
          style={[styles.base, { backgroundColor: bg, height: inactive ? height : height - depth }]}
        >
          {content}
        </Touchable>
      </View>
    );
  }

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
          height,
        },
        style,
      ]}
    >
      {content}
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
  edge: { position: 'absolute', left: 0, right: 0, bottom: 0, borderRadius: radius.pill, backgroundColor: colors.action.primaryPressed },
});
