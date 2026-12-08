import { useState, type ReactNode } from 'react';
import { Platform, type GestureResponderEvent, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { motion } from '@/theme';

const MAX_TILT = 5; // degrees: subtle depth, not a party trick
const PERSPECTIVE = 900;

type Props = { children: ReactNode; style?: StyleProp<ViewStyle> };

/**
 * Antigravity "spatial depth", kept restrained: while a finger (or mouse) is on
 * the card it leans a few degrees toward the touch point, then springs back
 * to flat. Touch handlers observe only: they never claim the responder, so
 * buttons inside the card keep working. Disabled under reduce motion.
 */
export function TiltSurface({ children, style }: Props) {
  const reduce = useReducedMotion();
  const [size, setSize] = useState({ w: 1, h: 1 });
  const rx = useSharedValue(0);
  const ry = useSharedValue(0);

  const lean = (x: number, y: number) => {
    if (reduce) return;
    const nx = Math.max(-1, Math.min(1, (x / size.w) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, (y / size.h) * 2 - 1));
    ry.value = withSpring(nx * MAX_TILT, motion.spring.follow);
    rx.value = withSpring(-ny * MAX_TILT, motion.spring.follow);
  };
  const rest = () => {
    rx.value = withSpring(0, motion.spring.settle);
    ry.value = withSpring(0, motion.spring.settle);
  };
  const fromTouch = (e: GestureResponderEvent) => lean(e.nativeEvent.locationX, e.nativeEvent.locationY);

  const anim = useAnimatedStyle(() => ({
    transform: [{ perspective: PERSPECTIVE }, { rotateX: `${rx.value}deg` }, { rotateY: `${ry.value}deg` }],
  }));

  // Mouse support for the web build (pointer events), touch everywhere else.
  const webPointer =
    Platform.OS === 'web'
      ? {
          onPointerMove: (e: { nativeEvent: { offsetX: number; offsetY: number } }) => lean(e.nativeEvent.offsetX, e.nativeEvent.offsetY),
          onPointerLeave: rest,
        }
      : {};

  return (
    <Animated.View
      onLayout={(e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width || 1, h: e.nativeEvent.layout.height || 1 })}
      onTouchStart={fromTouch}
      onTouchMove={fromTouch}
      onTouchEnd={rest}
      onTouchCancel={rest}
      {...webPointer}
      style={[style, anim]}
    >
      {children}
    </Animated.View>
  );
}
