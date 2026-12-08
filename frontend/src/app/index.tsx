import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SolanaGlyph, SolUPILogo, Text } from '@/components';
import { useAppState } from '@/state/AppState';
import { colors, radius, space } from '@/theme';

const SPLASH_MS = 1800;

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
    progress.set(withTiming(1, { duration: reduce ? 0 : SPLASH_MS - 200, easing: Easing.out(Easing.quad) }));
    const t = setTimeout(() => setMinTimePassed(true), SPLASH_MS);
    return () => clearTimeout(t);
  }, [progress, reduce]);

  useEffect(() => {
    if (!minTimePassed || restoring) return;
    if (signedIn) dispatch({ type: 'onboarded' });
    router.replace(signedIn ? '/home' : '/onboarding');
  }, [minTimePassed, restoring, signedIn, dispatch]);

  const bar = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  return (
    <View style={styles.root} accessibilityLabel="SolUPI. Spend stablecoins like local money. Loading">
      <StatusBar style="light" />

      <Animated.View entering={FadeIn.duration(500)} style={[styles.center, { paddingTop: insets.top }]}>
        <SolUPILogo layout="vertical" size={120} showTrademark />
        <Text variant="caption" tone="secondary" align="center" style={styles.tagline}>
          Spend stablecoins{'\n'}like local money.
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
  fill: { height: '100%', backgroundColor: colors.action.primary },
  powered: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs },
  solana: { letterSpacing: 2 },
});
