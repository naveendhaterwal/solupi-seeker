import { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { colors, layout, radius, space } from '@/theme';

function Bone({ width, height, round }: { width: DimensionValue; height: number; round?: boolean }) {
  return <View style={{ width, height, borderRadius: round ? radius.pill : radius.sm, backgroundColor: colors.cardMuted }} />;
}

/** Placeholder rows that breathe (opacity only) while content loads. */
export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  const reduce = useReducedMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    if (!reduce) o.value = withRepeat(withTiming(0.45, { duration: 800 }), -1, true);
  }, [o, reduce]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));

  return (
    <Animated.View style={[styles.wrap, anim]} accessibilityLabel="Loading" accessibilityRole="progressbar">
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.row}>
          <Bone width={layout.avatar} height={layout.avatar} round />
          <View style={styles.lines}>
            <Bone width="60%" height={14} />
            <Bone width="40%" height={12} />
          </View>
          <Bone width={56} height={14} />
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  lines: { flex: 1, gap: space.xs },
});
