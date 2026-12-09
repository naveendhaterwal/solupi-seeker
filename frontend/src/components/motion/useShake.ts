import { useCallback } from 'react';
import { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { motion } from '@/theme';

const LONG = { duration: motion.duration.micro, easing: motion.ease.smoothOut };
const SHORT = { duration: motion.duration.micro - 20, easing: motion.ease.smoothOut };

/**
 * Error-state shake (transitions.dev #12): left/right with a smaller
 * overshoot leg, 80ms then 60ms segments. Returns the style to spread on the
 * element that owns the visible border, and a trigger.
 */
export function useShake() {
  const x = useSharedValue(0);
  const reduce = useReducedMotion();

  const shake = useCallback(() => {
    if (reduce) return;
    try {
      requestAnimationFrame(() => {
        try {
          x.set(
            withSequence(
              withTiming(-motion.distance.small, LONG),
              withTiming(motion.distance.small, SHORT),
              withTiming(-motion.distance.micro, SHORT),
              withTiming(motion.distance.micro, SHORT),
              withTiming(0, LONG),
            ),
          );
        } catch {}
      });
    } catch {}
  }, [reduce, x]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  return { style, shake };
}
