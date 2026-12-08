import { useState } from 'react';
import { StyleSheet, View, type AccessibilityActionEvent, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { colors, layout, radius, space } from '@/theme';
import { Text } from '../primitives/Text';

type Props = {
  label: string;
  value: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  /** e.g. (v) => `${v} SOL` */
  format: (value: number) => string;
  disabled?: boolean;
};

const THUMB = space.xl + space.xxs; // 28: visible thumb; the touch area is the full 44pt row

/**
 * Picks an amount from 0 to `max` by dragging or tapping the track. It claims the
 * touch at once (minDistance 0), so a drag here never pulls a BottomSheet down.
 * Screen readers get an adjustable control that steps by about a tenth.
 */
export function AmountSlider({ label, value, max, step, onChange, format, disabled }: Props) {
  const [width, setWidth] = useState(0);
  const usable = Math.max(1, width - THUMB);
  const decimals = Math.max(0, -Math.floor(Math.log10(step)));
  const snap = (v: number) => Number(Math.min(max, Math.max(0, Math.round(v / step) * step)).toFixed(decimals));
  const fromX = (x: number) => snap(((x - THUMB / 2) / usable) * max);
  const pct = max > 0 ? value / max : 0;

  const pan = Gesture.Pan()
    .runOnJS(true)
    .minDistance(0)
    .enabled(!disabled && max > 0)
    .onBegin((e) => onChange(fromX(e.x)))
    .onUpdate((e) => onChange(fromX(e.x)))
    // A fast flick past either end may skip the last move event; the end position still lands it on 0 or max.
    .onEnd((e) => onChange(fromX(e.x)));

  const nudge = (e: AccessibilityActionEvent) => {
    const big = snap(Math.max(step, max / 10));
    onChange(snap(value + (e.nativeEvent.actionName === 'increment' ? big : -big)));
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Text variant="bodyMedium">{label}</Text>
        <Text variant="bodySemibold" style={styles.tabular}>{format(value)}</Text>
      </View>
      <GestureDetector gesture={pan}>
        <View
          style={styles.touch}
          onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ min: 0, max, now: value, text: format(value) }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={nudge}
        >
          <View style={styles.track}>
            <View style={[styles.fill, disabled && styles.offFill, { width: `${pct * 100}%` }]} />
          </View>
          <View style={[styles.thumb, disabled && styles.offThumb, { left: pct * usable }]} />
        </View>
      </GestureDetector>
      <View style={styles.scale}>
        <Text variant="caption" tone="secondary">{format(0)}</Text>
        <Text variant="caption" tone="secondary">{format(max)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  tabular: { fontVariant: ['tabular-nums'] },
  touch: { height: layout.touch, justifyContent: 'center' },
  track: { height: space.xxs, marginHorizontal: THUMB / 2, borderRadius: radius.pill, backgroundColor: colors.hairline, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.action.primary },
  thumb: {
    position: 'absolute',
    width: THUMB,
    height: THUMB,
    borderRadius: radius.pill,
    backgroundColor: colors.text.primary,
    borderWidth: space.xxs,
    borderColor: colors.action.primary,
  },
  offFill: { backgroundColor: colors.disabled },
  offThumb: { borderColor: colors.disabled, backgroundColor: colors.disabledLabel },
  scale: { flexDirection: 'row', justifyContent: 'space-between' },
});
