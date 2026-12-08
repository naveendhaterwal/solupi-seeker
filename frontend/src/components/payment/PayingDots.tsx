import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { colors } from '@/theme';

type Props = {
  size?: number;
  collapsing?: boolean;
};

type DotDef = {
  angleDeg: number;
  radius: number;
  size: number;
  color: string;
};

// One accent plus one neutral: the dots say "working", not "festival". Orange marks the larger dots only.
const DOTS: DotDef[] = [
  { angleDeg: 30, radius: 46, size: 16, color: colors.text.secondary },
  { angleDeg: 80, radius: 48, size: 10, color: colors.text.secondary },
  { angleDeg: 120, radius: 44, size: 12, color: colors.action.primary },
  { angleDeg: 160, radius: 18, size: 7, color: colors.text.secondary },
  { angleDeg: 215, radius: 44, size: 14, color: colors.text.secondary },
  { angleDeg: 250, radius: 20, size: 6, color: colors.text.secondary },
  { angleDeg: 290, radius: 42, size: 12, color: colors.text.secondary },
  { angleDeg: 345, radius: 48, size: 14, color: colors.action.primary },
  { angleDeg: 40, radius: 16, size: 6, color: colors.action.primary },
];

export function PayingDots({ size = 180, collapsing = false }: Props) {
  const reduce = useReducedMotion();
  const rotation = useSharedValue(0);
  const collapse = useSharedValue(collapsing ? 1 : 0);

  useEffect(() => {
    if (!reduce) {
      rotation.set(withRepeat(withTiming(1, { duration: 4000, easing: Easing.linear }), -1, false));
    }
  }, [rotation, reduce]);

  useEffect(() => {
    collapse.set(
      withTiming(collapsing ? 1 : 0, {
        duration: reduce ? 0 : 250,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
      })
    );
  }, [collapsing, collapse, reduce]);

  const spinStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value * 360}deg` }],
  }));

  const center = size / 2;

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <Animated.View style={[StyleSheet.absoluteFill, spinStyle]}>
        {DOTS.map((d, i) => {
          const rad = (d.angleDeg * Math.PI) / 180;
          return (
            <AnimatedDot
              key={i}
              center={center}
              rad={rad}
              baseRadius={d.radius}
              dotSize={d.size}
              color={d.color}
              collapse={collapse}
            />
          );
        })}
      </Animated.View>
    </View>
  );
}

function AnimatedDot({
  center,
  rad,
  baseRadius,
  dotSize,
  color,
  collapse,
}: {
  center: number;
  rad: number;
  baseRadius: number;
  dotSize: number;
  color: string;
  collapse: SharedValue<number>;
}) {
  const anim = useAnimatedStyle(() => {
    const currentRadius = interpolate(collapse.value, [0, 1], [baseRadius, 0]);
    const opacity = interpolate(collapse.value, [0, 0.8, 1], [1, 0.5, 0]);
    const x = center + currentRadius * Math.cos(rad) - dotSize / 2;
    const y = center + currentRadius * Math.sin(rad) - dotSize / 2;
    return {
      left: x,
      top: y,
      opacity,
      transform: [{ scale: interpolate(collapse.value, [0, 1], [1, 0.2]) }],
    };
  });

  return (
    <Animated.View
      style={[
        styles.dot,
        {
          width: dotSize,
          height: dotSize,
          borderRadius: dotSize / 2,
          backgroundColor: color,
        },
        anim,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
  },
});
