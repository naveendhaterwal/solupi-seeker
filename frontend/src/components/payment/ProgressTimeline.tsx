import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  cancelAnimation,
} from 'react-native-reanimated';
import { colors, radius, space } from '@/theme';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';

export type StepState = 'done' | 'active' | 'pending' | 'failed';
export type TimelineStep = { title: string; detail?: string; state: StepState };

const NODE = 28;

/**
 * Vertical payment timeline. State is data-driven so the same component can
 * later be bound to real backend events.
 */
export function ProgressTimeline({ steps, compact }: { steps: TimelineStep[]; compact?: boolean }) {
  return (
    <View accessibilityRole="list">
      {steps.map((s, i) => (
        <Step key={s.title} step={s} last={i === steps.length - 1} nextDone={steps[i + 1]?.state !== 'pending'} compact={compact} />
      ))}
    </View>
  );
}

function Step({ step, last, nextDone, compact }: { step: TimelineStep; last: boolean; nextDone: boolean; compact?: boolean }) {
  const a11yState = { done: 'completed', active: 'in progress', pending: 'waiting', failed: 'failed' }[step.state];
  return (
    <View style={styles.step} accessible accessibilityLabel={`${step.title}, ${a11yState}`}>
      <View style={styles.rail}>
        <Node state={step.state} />
        {!last && <View style={[styles.line, (step.state === 'done' && nextDone) && styles.lineDone]} />}
      </View>
      <View style={[styles.copy, !last && { paddingBottom: compact ? space.md : space.xl }]}>
        <Text variant="bodyLMedium" tone={step.state === 'pending' ? 'secondary' : 'primary'}>{step.title}</Text>
        {step.detail ? <Text variant="body" tone="secondary">{step.detail}</Text> : null}
      </View>
    </View>
  );
}

function Node({ state }: { state: StepState }) {
  const reduce = useReducedMotion();
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (state === 'active' && !reduce) {
      pulse.value = withRepeat(withTiming(0.35, { duration: 700 }), -1, true);
    } else {
      cancelAnimation(pulse);
      pulse.value = 1;
    }
  }, [state, reduce, pulse]);
  const halo = useAnimatedStyle(() => ({ opacity: 1 - pulse.value + 0.2, transform: [{ scale: 1.5 - pulse.value * 0.3 }] }));

  if (state === 'done') {
    return (
      <View style={[styles.node, styles.nodeDone]}>
        <Icon name="check" size={16} color={colors.action.onPrimary} strokeWidth={2.6} />
      </View>
    );
  }
  if (state === 'failed') {
    return (
      <View style={[styles.node, styles.nodeFailed]}>
        <Icon name="close" size={16} color={colors.text.onDark} strokeWidth={2.6} />
      </View>
    );
  }
  if (state === 'active') {
    return (
      <View style={styles.nodeWrap}>
        <Animated.View style={[styles.halo, halo]} />
        <View style={[styles.node, styles.nodeActive]}>
          <View style={styles.core} />
        </View>
      </View>
    );
  }
  return <View style={[styles.node, styles.nodePending]} />;
}

const styles = StyleSheet.create({
  step: { flexDirection: 'row', gap: space.lg },
  rail: { alignItems: 'center', width: NODE },
  line: { flex: 1, width: 2, marginVertical: space.xxs, backgroundColor: colors.hairline, borderRadius: 1 },
  lineDone: { backgroundColor: colors.action.primary },
  copy: { flex: 1, gap: 2, paddingTop: 2 },
  nodeWrap: { width: NODE, height: NODE, alignItems: 'center', justifyContent: 'center' },
  node: { width: NODE, height: NODE, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  nodeDone: { backgroundColor: colors.action.primary },
  nodeFailed: { backgroundColor: colors.error },
  nodeActive: { borderWidth: 2, borderColor: colors.action.primary, backgroundColor: colors.card },
  core: { width: 14, height: 14, borderRadius: radius.pill, backgroundColor: colors.action.primary },
  halo: { position: 'absolute', width: NODE, height: NODE, borderRadius: radius.pill, backgroundColor: colors.hairline },
  nodePending: { borderWidth: 2, borderColor: colors.hairline, backgroundColor: colors.card },
});
