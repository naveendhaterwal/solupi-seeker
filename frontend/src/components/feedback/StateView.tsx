import type { ReactNode } from 'react';
import { StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { Image } from 'expo-image';
import { colors, layout, radius, space, type IconName, type StatusTone } from '@/theme';
import { Button } from '../buttons/Button';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';

/** `quiet`: a text-weight secondary, so two filled buttons never compete (anti-slop V9). */
type Action = { label: string; onPress?: () => void; icon?: IconName; loading?: boolean; quiet?: boolean };

type Props = {
  title: string;
  body?: string;
  icon?: IconName;
  /** `identity`: ivory disc for "this is yours" moments (wallet ready), not a status colour (anti-slop V10). */
  tone?: StatusTone | 'identity';
  primary?: Action;
  secondary?: Action;
  compact?: boolean;
  /** Brand art in place of the icon disc, for the one moment that continues onboarding (wallet ready). */
  art?: ImageSourcePropType;
  /** Read by screen readers when `art` is set. */
  artLabel?: string;
  /** Supporting detail shown between the explanation and the actions. */
  children?: ReactNode;
};

/**
 * Shared layout for empty, error, pending and success states:
 * disc · serif title · explanation · actions.
 */
export function StateView({ title, body, icon = 'info', tone = 'neutral', primary, secondary, compact, art, artLabel, children }: Props) {
  const { fg, bg } = tone === 'identity' ? { fg: colors.selected.onSolid, bg: colors.selected.solid } : colors.status[tone];
  return (
    <View style={[styles.wrap, compact && styles.compact]}>
      {art ? (
        <Image source={art} style={styles.art} contentFit="contain" accessibilityLabel={artLabel} />
      ) : (
        <View style={[styles.disc, { backgroundColor: bg }]}>
          <Icon name={icon} size="xl" color={fg} />
        </View>
      )}
      <View style={styles.copy}>
        <Text variant={compact ? 'section' : 'serifTitle'} align="center" accessibilityRole="header">{title}</Text>
        {body ? <Text tone="secondary" align="center">{body}</Text> : null}
      </View>
      {children ? <View style={styles.detail}>{children}</View> : null}
      {(primary || secondary) && (
        <View style={styles.actions}>
          {primary && <Button label={primary.label} icon={primary.icon} loading={primary.loading} disabled={primary.loading} onPress={primary.onPress} />}
          {secondary && <Button kind={secondary.quiet ? 'ghost' : 'secondary'} label={secondary.label} icon={secondary.icon} onPress={secondary.onPress} />}
        </View>
      )}
    </View>
  );
}

export const EmptyState = (p: Omit<Props, 'tone'>) => <StateView compact tone="neutral" {...p} />;
export const ErrorState = (p: Omit<Props, 'tone'> & { tone?: 'error' | 'warning' }) => <StateView tone="error" icon="alert" {...p} />;
export const SuccessState = (p: Omit<Props, 'tone'>) => <StateView tone="success" icon="checkCircle" {...p} />;

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.xl, paddingVertical: space.x3 },
  compact: { gap: space.md, paddingVertical: space.xxl },
  disc: { width: layout.avatarLg + space.xxl, height: layout.avatarLg + space.xxl, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  /** Square art; the image's own background is colors.bg, so it has no frame. */
  art: { width: layout.heroArt, height: layout.heroArt },
  copy: { gap: space.xs, alignItems: 'center', maxWidth: 320 },
  actions: { alignSelf: 'stretch', gap: space.sm },
  detail: { alignSelf: 'stretch' },
});
