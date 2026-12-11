import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import Animated, { FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SolanaGlyph, SolUPILogo, Text } from '@/components';
import { useAppState } from '@/state/AppState';
import { colors, motion, radius, space } from '@/theme';

/** Shortest the brand moment shows; routing waits longer only while the wallet restores (apple-design: never make people wait for decoration). */
const SPLASH_MS = motion.duration.verySlow;

/** Brand moment: logo, promise, a quiet progress hairline, then sign-in or Home. */
export default function SplashScreen() {
  const { wallet, dispatch } = useAppState();
  const [minTimePassed, setMinTimePassed] = useState(false);
  // Wait for the wallet SDK to restore any session, so returning users skip sign-in.
  const restoring = wallet.status === 'initializing';
  const signedIn = wallet.status === 'ready';
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(withTiming(1, { duration: reduce ? 0 : SPLASH_MS, easing: motion.ease.smoothOut }));
    const t = setTimeout(() => setMinTimePassed(true), SPLASH_MS);
    return () => clearTimeout(t);
  }, [progress, reduce]);

  useEffect(() => {
    if (!minTimePassed || restoring) return;
    if (signedIn) dispatch({ type: 'onboarded' });
    router.replace(signedIn ? '/home' : '/onboarding');
  }, [minTimePassed, restoring, signedIn, dispatch]);

  // scaleX from the left edge, not width: transform only, no layout pass per frame.
  const bar = useAnimatedStyle(() => ({ transform: [{ scaleX: progress.get() }] }));

  return (
    <View style={styles.root} accessibilityLabel="SolUPI. Scan, pay, done. Loading">
      <StatusBar style="light" />

      <Animated.View entering={FadeIn.duration(motion.duration.verySlow)} style={[styles.center, { paddingTop: insets.top }]}>
        <SolUPILogo layout="vertical" size={120} showTrademark />
        <Text variant="caption" tone="secondary" align="center" style={styles.tagline}>
          Scan, pay, done.
        </Text>
        <View style={styles.track} accessibilityRole="progressbar">
          <Animated.View style={[styles.fill, bar]} />
        </View>
      </Animated.View>

      <View style={[styles.powered, { paddingBottom: insets.bottom + space.xl }]}>
        <SolanaGlyph size={18} />
        <Text variant="bodySemibold" tone="onDark" style={styles.solana}>Solana</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xl, marginBottom: '34%' },
  tagline: { letterSpacing: 4, lineHeight: 24 },
  track: { width: 96, height: 2, borderRadius: radius.pill, backgroundColor: colors.hairline, overflow: 'hidden' },
  fill: { width: '100%', height: '100%', backgroundColor: colors.action.primary, transformOrigin: 'left' },
  powered: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs },
  solana: { letterSpacing: 2 },
});
