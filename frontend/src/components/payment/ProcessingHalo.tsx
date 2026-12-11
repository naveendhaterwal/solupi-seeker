import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { colors, motion, radius } from '@/theme';
import { SolUPILogo } from '../brand/SolUPILogo';

type Props = {
  size?: number;
  /** 0–1 progress drawn as the green arc. */
  progress: number;
  /** Replaces the SolUPI mark in the disc (e.g. the UPI logo during hand-off). */
  center?: ReactNode;
  /** light: white disc for third-party logos. */
  disc?: 'dark' | 'light';
  /** false for a stopped state (payment failed): a turning arc reads as "still loading". */
  spinning?: boolean;
};

/**
 * Processing visual from the reference: dark SolUPI disc,
 * with an orange progress arc on a hairline track that grows and turns.
 */
export function ProcessingHalo({ size = 220, progress, center, disc: discTone = 'dark', spinning = true }: Props) {
  const reduce = useReducedMotion();
  const spin = useSharedValue(0);

  useEffect(() => {
    if (!reduce && spinning) spin.set(withRepeat(withTiming(1, { duration: motion.duration.spin, easing: Easing.linear }), -1, false));
    else spin.set(0);
  }, [spin, reduce, spinning]);

  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.get() * 360}deg` }] }));

  const r = size / 2 - 6;
  const c = 2 * Math.PI * r;
  const arc = Math.max(0.12, progress) * c;
  const disc = size * 0.5;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityRole={spinning ? 'progressbar' : undefined} accessibilityValue={spinning ? { min: 0, max: 100, now: Math.round(progress * 100) } : undefined}>
      <View style={[styles.ring, { width: size, height: size }]} />
      <View style={[styles.ring, { width: size * 0.82, height: size * 0.82 }]} />
      <View style={[styles.glow, { width: disc * 1.32, height: disc * 1.32 }]} />
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.hairline}
          strokeWidth={4}
          fill="none"
        />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, turn]}>
        <Svg width={size} height={size}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={colors.action.primary}
            strokeWidth={4}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${arc} ${c}`}
          />
        </Svg>
      </Animated.View>
      <View style={[styles.disc, { width: disc, height: disc }, discTone === 'light' && styles.discLight]}>
        {center ?? <SolUPILogo variant="mark" tone="mono-light" size={disc * 0.42} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { position: 'absolute', borderRadius: radius.pill, borderWidth: 1, borderColor: colors.hairline },
  glow: { position: 'absolute', borderRadius: radius.pill, backgroundColor: colors.hairline },
  disc: { borderRadius: radius.pill, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  discLight: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.hairline },
});
