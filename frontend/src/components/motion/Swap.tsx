import { useEffect, useRef, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { motion } from '@/theme';

type Kind = 'text' | 'icon' | 'digit';

type Props = {
  /** When this changes, the content re-enters. */
  swapKey: string | number | boolean;
  children: ReactNode;
  /** text: 4px rise, 150ms · icon: scale from 0.9, 250ms · digit: 8px pop with overshoot, 500ms */
  kind?: Kind;
  /** Also play on first mount (digits typed into an amount). */
  appear?: boolean;
  style?: StyleProp<ViewStyle>;
};

const RECIPE = {
  text: { y: motion.distance.micro, scale: 1, ms: motion.duration.quick, easing: motion.ease.smoothOut },
  icon: { y: 0, scale: motion.scale.enter, ms: motion.duration.fast, easing: motion.ease.smoothOut },
  digit: { y: motion.distance.base, scale: 1, ms: motion.duration.verySlow, easing: motion.ease.digit },
} as const;

/**
 * In-place swap (transitions.dev #04 text swap, #09 icon swap, #02 number pop).
 * Driven by shared values rather than layout animations, so the element never
 * leaves normal layout flow while it animates, on web or native.
 */
export function Swap({ swapKey, children, kind = 'text', appear = false, style }: Props) {
  const r = RECIPE[kind];
  const reduce = useReducedMotion();
  const t = useSharedValue(appear && !reduce ? 0 : 1);
  const first = useRef(true);

  useEffect(() => {
    if (first.current && !appear) {
      first.current = false;
      return;
    }
    first.current = false;
    if (reduce) {
      t.set(1);
      return;
    }
    t.set(0);
    t.set(withTiming(1, { duration: r.ms, easing: r.easing }));
  }, [swapKey, appear, reduce, r.ms, r.easing, t]);

  const anim = useAnimatedStyle(() => ({
    opacity: t.value,
    transform: [{ translateY: (1 - t.value) * r.y }, { scale: r.scale + (1 - r.scale) * t.value }],
  }));

  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}
