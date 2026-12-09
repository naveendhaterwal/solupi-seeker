import { useState, type ReactNode } from 'react';
import { Pressable, type GestureResponderEvent, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { colors, motion } from '@/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Feedback = 'scale' | 'plunk' | 'highlight' | 'opacity' | 'none';

type Props = Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** scale: buttons and tiles · plunk: commit buttons (face sinks onto its edge) · highlight: list rows · opacity: text and icons */
  feedback?: Feedback;
  accessibilityLabel?: string;
};

/**
 * Every tappable surface goes through here so press feedback is identical app-wide.
 *
 * Uses Reanimated 4 CSS transitions: the pressed state flips a style value and
 * the transition runs natively on the UI thread. No per-instance shared values
 * or worklets, so a screen with 100 rows costs nothing until one is touched.
 * Press and release both take 150ms, ease-out, no overshoot: a press has no momentum to carry, so nothing
 * bounces (emil animate-expo: press feedback 100–150ms, bounce only after a flick). With reduce motion on,
 * scale and plunk become an opacity dip, so the press is still seen without anything moving.
 */
export function Touchable({ children, style, feedback = 'scale', disabled, hitSlop = 4, onPressIn, onPressOut, ...rest }: Props) {
  const [pressed, setPressed] = useState(false);
  const reduced = useReducedMotion();
  const kind: Feedback = reduced && (feedback === 'scale' || feedback === 'plunk') ? 'opacity' : feedback;

  const handleIn = (e: GestureResponderEvent) => {
    setPressed(true);
    onPressIn?.(e);
  };
  const handleOut = (e: GestureResponderEvent) => {
    setPressed(false);
    onPressOut?.(e);
  };

  const fx =
    kind === 'scale'
      ? { transform: [{ scale: pressed ? motion.scale.press : 1 }], transitionProperty: 'transform' as const }
      : kind === 'plunk'
        ? { transform: [{ translateY: pressed ? motion.distance.plunk : 0 }], transitionProperty: 'transform' as const }
        : kind === 'opacity'
          ? { opacity: pressed ? 0.55 : 1, transitionProperty: 'opacity' as const }
          : kind === 'highlight'
            ? { backgroundColor: pressed ? colors.raised : 'transparent', transitionProperty: 'backgroundColor' as const }
            : null;

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      hitSlop={hitSlop}
      {...rest}
      onPressIn={handleIn}
      onPressOut={handleOut}
      style={[
        style,
        fx,
        fx && {
          transitionDuration: motion.duration.quick,
          transitionTimingFunction: motion.css.smoothOut,
        },
      ]}
    >
      {children}
    </AnimatedPressable>
  );
}
