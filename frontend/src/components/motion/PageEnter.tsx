import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { motion } from '@/theme';

/**
 * Web-only page entrance (transitions.dev #08 "page side-by-side": 8 px slide + fade, 250 ms smooth-out).
 *
 * Why it exists: the native stack has no transitions on web, so a push there is an instant cut.
 * On iOS/Android the native push already is the motion, so the root layout only uses this on web.
 * A CSS animation plays once on mount: a pushed screen enters; going back reveals the screen below,
 * which is already mounted and doesn't replay.
 */
export function PageEnter({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <Animated.View
      style={[
        styles.fill,
        !reduce && {
          animationName: motion.keyframes.page,
          animationDuration: motion.duration.fast,
          animationTimingFunction: motion.css.smoothOut,
          animationFillMode: 'backwards',
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
