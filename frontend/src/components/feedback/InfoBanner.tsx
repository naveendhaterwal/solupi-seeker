import { StyleSheet, View } from 'react-native';
import { colors, iconSize, radius, space, type IconName } from '@/theme';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';

type Props = {
  title: string;
  body?: string;
  icon?: IconName;
  onPress?: () => void;
  tone?: 'success' | 'info';
};

/** Informational status banner and inline notes. */
export function InfoBanner({ title, body, icon = 'shieldCheck', onPress, tone = 'success' }: Props) {
  const content = (
    <>
      <Icon name={icon} size={tone === 'success' ? iconSize.xl : iconSize.md} color={tone === 'success' ? colors.status.success.fg : colors.text.secondary} strokeWidth={tone === 'success' ? 2 : undefined} />
      <View style={styles.text}>
        <Text variant={tone === 'success' ? 'bodyMedium' : 'caption'}>{title}</Text>
        {body ? <Text variant="caption" tone="secondary">{body}</Text> : null}
      </View>
      {onPress && <Icon name="chevronRight" color={colors.text.secondary} />}
    </>
  );
  const style = [styles.base, tone === 'info' && styles.info];
  return onPress ? (
    <Touchable onPress={onPress} accessibilityLabel={title} style={style}>{content}</Touchable>
  ) : (
    <View style={style}>{content}</View>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.status.success.bg,
  },
  // Info is a plain note, not good news: neutral raised surface, no green.
  info: { alignItems: 'flex-start', gap: space.sm, backgroundColor: colors.raised },
  text: { flex: 1, gap: 2 },
});
