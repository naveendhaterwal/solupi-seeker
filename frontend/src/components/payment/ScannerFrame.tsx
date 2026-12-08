import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { colors, motion, radius } from '@/theme';

const ARM = 44;
const STROKE = 4;

/** Four corner brackets around the viewfinder, with the sweeping orange scan line from the reference. */
export function ScannerFrame({ size, children, scanning = true }: { size: number; children?: ReactNode; scanning?: boolean }) {
  const reduce = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (!reduce && scanning) {
      t.set(withRepeat(withTiming(1, { duration: motion.duration.scannerSweep, easing: motion.ease.linear }), -1, true));
    } else {
      t.set(0);
    }
  }, [t, reduce, scanning]);
  const line = useAnimatedStyle(() => ({
    opacity: scanning ? colors.scanner.lineOpacity : 0,
    transform: [{ translateY: (reduce ? 0.5 : t.get()) * (size - 40) + 20 }],
  }));

  return (
    <View style={{ width: size, height: size }}>
      <View style={[StyleSheet.absoluteFill, styles.window]}>{children}</View>
      {scanning && <Animated.View style={[styles.line, line]} />}
      <Corner style={{ top: 0, left: 0, borderTopWidth: STROKE, borderLeftWidth: STROKE, borderTopLeftRadius: radius.hero }} />
      <Corner style={{ top: 0, right: 0, borderTopWidth: STROKE, borderRightWidth: STROKE, borderTopRightRadius: radius.hero }} />
      <Corner style={{ bottom: 0, left: 0, borderBottomWidth: STROKE, borderLeftWidth: STROKE, borderBottomLeftRadius: radius.hero }} />
      <Corner style={{ bottom: 0, right: 0, borderBottomWidth: STROKE, borderRightWidth: STROKE, borderBottomRightRadius: radius.hero }} />
    </View>
  );
}

function Corner({ style }: { style: object }) {
  return <View style={[styles.corner, style]} />;
}

const styles = StyleSheet.create({
  window: { margin: STROKE + 6, borderRadius: radius.lg, overflow: 'hidden' },
  corner: { position: 'absolute', width: ARM, height: ARM, borderColor: colors.scanner.frame },
  line: {
    position: 'absolute',
    left: STROKE,
    right: STROKE,
    top: 0,
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.scanner.line,
  },
});
