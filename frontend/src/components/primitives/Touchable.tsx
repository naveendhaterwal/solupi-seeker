import { useState, type ReactNode } from 'react';
import { Pressable, type GestureResponderEvent, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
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
 * Press-in is quick (80ms); release is slower and springy-feeling (250ms bounce).
 */
export function Touchable({ children, style, feedback = 'scale', disabled, hitSlop = 4, onPressIn, onPressOut, ...rest }: Props) {
  const [pressed, setPressed] = useState(false);

  const handleIn = (e: GestureResponderEvent) => {
    setPressed(true);
    onPressIn?.(e);
  };
  const handleOut = (e: GestureResponderEvent) => {
    setPressed(false);
    onPressOut?.(e);
  };

  const fx =
    feedback === 'scale'
      ? { transform: [{ scale: pressed ? motion.scale.press : 1 }], transitionProperty: 'transform' as const }
      : feedback === 'plunk'
        ? { transform: [{ translateY: pressed ? motion.distance.plunk : 0 }], transitionProperty: 'transform' as const }
        : feedback === 'opacity'
          ? { opacity: pressed ? 0.55 : 1, transitionProperty: 'opacity' as const }
          : feedback === 'highlight'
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
          transitionDuration: pressed ? motion.duration.quick : motion.duration.fast,
          // A plunk rises back with no overshoot: a pressed key doesn't bounce.
          transitionTimingFunction: pressed || feedback === 'plunk' ? motion.css.smoothOut : motion.css.bounce,
        },
      ]}
    >
      {children}
    </AnimatedPressable>
  );
}
