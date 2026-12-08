import { useEffect } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { motion } from '@/theme';

type Props = {
  /** Selected slot. */
  index: number;
  /** Width of one slot and the gap between slots, in px. */
  slotWidth: number;
  gap?: number;
  /** Inset of the first slot from the container's left edge. */
  offset?: number;
  /** Pill width; defaults to the slot width. */
  width?: number;
  /** Explicit top offset */
  top?: number;
  /** Explicit pill height */
  height?: number;
  style?: StyleProp<ViewStyle>;
};

/**
 * Tabs sliding (transitions.dev #16): one pill travels to the active slot,
 * 250ms smooth-out, symmetric. Snaps without animating on first layout.
 */
export function SlidingPill({ index, slotWidth, gap = 0, offset = 0, width, top, height, style }: Props) {
  const w = width ?? slotWidth;
  const target = offset + index * (slotWidth + gap) + (slotWidth - w) / 2;
  const x = useSharedValue(target);
  const ready = useSharedValue(slotWidth > 0);

  useEffect(() => {
    if (!ready.value) {
      x.value = target;
      ready.value = slotWidth > 0;
      return;
    }
    x.value = withTiming(target, { duration: motion.duration.fast, easing: motion.ease.smoothOut });
  }, [target, slotWidth, x, ready]);

  const anim = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  if (slotWidth <= 0) return null;

  const yStyle: ViewStyle = top !== undefined && height !== undefined
    ? { top, height }
    : { top: 0, bottom: 0 };

  return <Animated.View style={[styles.pill, yStyle, { width: w }, style, anim]} />;
}

const styles = StyleSheet.create({
  pill: { position: 'absolute', left: 0, pointerEvents: 'none' },
});
