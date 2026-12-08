import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { colors, layout, space, type IconName } from '@/theme';
import { IconButton } from '../buttons/IconButton';
import { Text } from '../primitives/Text';

type Action = { icon: IconName; label: string; onPress?: () => void };

type Props = {
  title?: string;
  /** large: left-aligned screen title (tab roots) · bar: centred title with back button */
  variant?: 'bar' | 'large';
  /** Leading control. 'back' pops the stack, 'close' too but reads as dismiss. false hides it. */
  leading?: 'back' | 'close' | false;
  onLeading?: () => void;
  trailing?: Action | ReactNode;
  tone?: 'soft' | 'dark';
};

function isAction(t: unknown): t is Action {
  return !!t && typeof t === 'object' && 'icon' in (t as object);
}

export function AppHeader({ title, variant = 'bar', leading = 'back', onLeading, trailing, tone = 'soft' }: Props) {
  const goBack = onLeading ?? (() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home')));
  const trailingNode = isAction(trailing) ? (
    <IconButton icon={trailing.icon} label={trailing.label} onPress={trailing.onPress} tone={tone} />
  ) : (
    trailing
  );

  const bg = tone === 'dark' ? colors.scanner.backdrop : colors.bg;

  if (variant === 'large') {
    return (
      <View style={[styles.wrap, styles.large, { backgroundColor: bg }]}>
        <Text variant="title" accessibilityRole="header">{title}</Text>
        {trailingNode}
      </View>
    );
  }

  return (
    <View style={[styles.wrap, { backgroundColor: bg }]}>
      <View style={styles.side}>
        {leading && (
          <IconButton
            icon={leading === 'close' ? 'close' : 'back'}
            label={leading === 'close' ? 'Close' : 'Back'}
            onPress={goBack}
            tone={tone}
          />
        )}
      </View>
      {title ? (
        <Text variant="headerTitle" tone={tone === 'dark' ? 'onDark' : 'primary'} accessibilityRole="header" numberOfLines={1} style={styles.title}>
          {title}
        </Text>
      ) : (
        <View style={styles.title} />
      )}
      <View style={[styles.side, styles.end]}>{trailingNode}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    minHeight: layout.headerHeight,
    paddingHorizontal: layout.screenX,
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    zIndex: 10,
  },
  large: { justifyContent: 'space-between', paddingTop: space.xs },
  side: { width: layout.touch + space.xs, alignItems: 'flex-start' },
  end: { alignItems: 'flex-end' },
  title: { flex: 1, textAlign: 'center' },
});
