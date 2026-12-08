import { useState, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { motion } from '@/theme';

type Props = {
  children: ReactNode;
  /** Position in its group; drives the capped stagger. */
  index?: number;
  /** rise: staggered entrance · success: the success-check bob */
  variant?: 'rise' | 'success';
  style?: StyleProp<ViewStyle>;
};

/**
 * Staggered entrance (transitions.dev texts-reveal + antigravity "domino" rule):
 * rise 12px and fade in over 500ms, 40ms apart, capped at 280ms total.
 *
 * Built on a Reanimated 4 CSS animation, so it runs natively, stays in normal
 * layout flow while it plays, and runs exactly once per mount. The delay is
 * fixed at mount so a list re-filtering never restarts a row's entrance.
 * Rows that leave are removed immediately (no exit overlap).
 */
export function Rise({ children, index = 0, variant = 'rise', style }: Props) {
  const reduce = useReducedMotion();
  const [delay] = useState(() => motion.staggerDelay(index));
  if (reduce) return <Animated.View style={style}>{children}</Animated.View>;
  return (
    <Animated.View
      style={[
        style,
        {
          animationName: motion.keyframes[variant],
          animationDuration: variant === 'success' ? motion.duration.verySlow : motion.duration.fast,
          animationDelay: delay,
          animationTimingFunction: variant === 'success' ? motion.css.bounce : motion.css.smoothOut,
          animationFillMode: 'backwards',
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
