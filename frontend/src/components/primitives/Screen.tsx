import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, RefreshControl, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Animated, { useAnimatedScrollHandler, type SharedValue } from 'react-native-reanimated';
import { colors, layout, space } from '@/theme';

type Background = 'bg' | 'card' | 'dark' | 'transparent';

type Props = {
  children: ReactNode;
  /** Rendered above the scroll area, outside it (e.g. AppHeader). */
  header?: ReactNode;
  /** Sticky bottom area (primary CTA). Always stays above the keyboard. */
  footer?: ReactNode;
  scroll?: boolean;
  background?: Background;
  /** Horizontal screen padding on the content area. */
  padded?: boolean;
  /** Tab screens sit above the tab bar, so they skip the bottom inset. */
  edges?: Edge[];
  contentStyle?: StyleProp<ViewStyle>;
  keyboardShouldPersistTaps?: 'always' | 'handled' | 'never';
  /** Receives the vertical scroll offset on the UI thread (parallax). */
  scrollY?: SharedValue<number>;
  /** Pull-to-refresh on the scroll area. The spinner stays until the promise settles. */
  onRefresh?: () => Promise<unknown>;
};

const bgFor: Record<Background, string> = {
  bg: colors.bg,
  card: colors.card,
  dark: colors.scanner.backdrop,
  transparent: 'transparent',
};

/**
 * Screen scaffold: safe areas, optional scroll, keyboard avoidance and a
 * sticky footer. Every route renders inside one of these.
 */
export function Screen({
  children,
  header,
  footer,
  scroll = true,
  background = 'bg',
  padded = true,
  edges = ['top', 'bottom'],
  contentStyle,
  keyboardShouldPersistTaps = 'handled',
  scrollY,
  onRefresh,
}: Props) {
  const [refreshing, setRefreshing] = useState(false);
  const pull = onRefresh
    ? () => {
        setRefreshing(true);
        onRefresh()
          .catch(() => undefined)
          .finally(() => setRefreshing(false));
      }
    : undefined;
  const onScroll = useAnimatedScrollHandler((e) => {
    if (scrollY) scrollY.set(e.contentOffset.y);
  });
  const content = [styles.content, padded && styles.padded, contentStyle];

  return (
    <SafeAreaView edges={edges} style={[styles.root, { backgroundColor: bgFor[background] }]}>
      <StatusBar style="light" />
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        {header ? <View style={styles.headerHost}>{header}</View> : null}
        {scroll ? (
          <Animated.ScrollView
            style={styles.flex}
            onScroll={onScroll}
            scrollEventThrottle={16}
            contentContainerStyle={[content, styles.scrollGrow]}
            keyboardShouldPersistTaps={keyboardShouldPersistTaps}
            showsVerticalScrollIndicator={false}
            refreshControl={
              pull ? (
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={pull}
                  tintColor={colors.text.secondary}
                  colors={[colors.orange]}
                  progressBackgroundColor={colors.card}
                />
              ) : undefined
            }
          >
            {children}
          </Animated.ScrollView>
        ) : (
          <View style={[styles.flex, content]}>{children}</View>
        )}
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  headerHost: { zIndex: 10, elevation: 3 },
  content: { width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center' },
  padded: { paddingHorizontal: layout.screenX },
  scrollGrow: { flexGrow: 1, paddingBottom: space.xl },
  footer: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: layout.screenX,
    paddingTop: space.sm,
    paddingBottom: space.md,
    gap: space.xs,
  },
});
