import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { colors, layout, motion, radius, space, type IconName } from '@/theme';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';
import { Rise } from '../motion/Rise';

export type StackStep = {
  /** Stable per step: a new key in front is what plays the fold-and-rise. */
  key: string;
  icon: IconName;
  title: string;
  detail?: string;
  state: 'done' | 'active' | 'failed';
  /** Secondary action shown under the detail (e.g. the explorer link). */
  extra?: ReactNode;
};

/** A pull of this many points down opens the stack, up closes it. */
const PULL = space.xl;

/**
 * Payment progress as a stack (CRED / iOS notification-stack pattern): only the newest step is in front.
 * When a new step arrives, the previous card folds back (up, smaller, dimmer, content gone) and the new one
 * rises over it, so the user reads one thing at a time. Pull down (or tap) to fan every step out as a list,
 * newest first; pull up or tap again to fold it back.
 *
 * Steps come in chronological order. Motion is Reanimated 4 CSS keyframes keyed by the step, so each
 * transition plays once on mount and costs nothing at rest. Reduce motion: no fold, no pulse, cards just swap.
 *
 * The pull only works when no native ScrollView sits around the stack: on Android a ScrollView claims a
 * vertical drag before this pan can activate. Screens that want the pull render without scroll while folded
 * (see pay/upi-processing). Tap always works.
 */
type Props = {
  steps: StackStep[];
  /** Controlled open state (optional): lets the screen turn on scrolling only while the list is open. */
  expanded?: boolean;
  onExpandedChange?: (open: boolean) => void;
};

export function StepStack({ steps, expanded: expandedProp, onExpandedChange }: Props) {
  const reduce = useReducedMotion();
  const [expandedOwn, setExpandedOwn] = useState(false);
  const expanded = expandedProp ?? expandedOwn;
  const setExpanded = (open: boolean) => {
    if (expandedProp === undefined) setExpandedOwn(open);
    onExpandedChange?.(open);
  };
  const front = steps[steps.length - 1];
  const behind = steps[steps.length - 2];
  if (!front) return null;

  const pull = Gesture.Pan()
    .activeOffsetY([-PULL / 2, PULL / 2])
    .failOffsetX([-PULL / 2, PULL / 2])
    .onEnd((e) => {
      if (e.translationY > PULL) setExpanded(true);
      else if (e.translationY < -PULL) setExpanded(false);
    })
    .runOnJS(true);

  const earlier = steps.length - 1;
  const a11yLabel = expanded
    ? `Payment steps, all ${steps.length} shown. Double tap to fold them.`
    : `${front.title}. ${front.detail ?? ''}${earlier ? ` ${earlier} earlier ${earlier === 1 ? 'step' : 'steps'}, double tap to show.` : ''}`;

  return (
    <GestureDetector gesture={pull}>
      <View>
        {expanded ? (
          <View style={styles.list}>
            {[...steps].reverse().map((s, i) => (
              <Rise key={s.key} index={i}>
                <StepCard step={s} reduce={reduce} />
              </Rise>
            ))}
            <Touchable onPress={() => setExpanded(false)} feedback="opacity" accessibilityLabel="Fold the steps" style={styles.toggle}>
              <Text variant="captionMedium" tone="secondary">Show less</Text>
            </Touchable>
          </View>
        ) : (
          <Touchable
            onPress={() => earlier && setExpanded(true)}
            disabled={!earlier}
            feedback="none"
            accessibilityRole="button"
            accessibilityLabel={a11yLabel}
            accessibilityState={{ expanded: false }}
            style={[styles.stack, earlier > 0 && styles.stackWithPeek]}
          >
            {behind ? (
              <Animated.View key={`back-${behind.key}`} pointerEvents="none" style={[styles.peek, reduce ? styles.peekRest : foldBack]}>
                <Animated.View style={reduce ? styles.hidden : contentOut}>
                  <StepCard step={behind} reduce />
                </Animated.View>
              </Animated.View>
            ) : null}
            <Animated.View key={`front-${front.key}`} style={reduce ? null : riseIn}>
              <StepCard step={front} reduce={reduce} />
            </Animated.View>
          </Touchable>
        )}
      </View>
    </GestureDetector>
  );
}

function StepCard({ step, reduce }: { step: StackStep; reduce: boolean }) {
  const live = step.state === 'active';
  const failed = step.state === 'failed';
  return (
    <View style={styles.card}>
      <View style={[styles.tile, live && styles.tileLive, failed && styles.tileFailed]}>
        {live && !reduce ? <Animated.View pointerEvents="none" style={[styles.ring, pulse]} /> : null}
        <Icon name={failed ? 'alert' : step.icon} color={live ? colors.step.live : failed ? colors.status.error.fg : colors.text.primary} />
      </View>
      <View style={styles.body}>
        <Text variant="bodySemibold" numberOfLines={2}>{step.title}</Text>
        {step.detail ? <Text variant="bodyS" tone="secondary">{step.detail}</Text> : null}
        {step.extra}
      </View>
      {step.state === 'done' ? <Icon name="check" size="sm" color={colors.status.success.fg} /> : null}
    </View>
  );
}

const foldBack = {
  animationName: motion.keyframes.foldBack,
  animationDuration: motion.duration.slow,
  animationTimingFunction: motion.css.smoothOut,
  animationFillMode: 'both',
} as const;

const contentOut = {
  animationName: motion.keyframes.fadeOut,
  animationDuration: motion.duration.quick,
  animationFillMode: 'both',
} as const;

const riseIn = {
  animationName: motion.keyframes.rise,
  animationDuration: motion.duration.verySlow,
  animationDelay: motion.duration.micro,
  animationTimingFunction: motion.css.smoothOut,
  animationFillMode: 'backwards',
} as const;

const pulse = {
  animationName: motion.keyframes.pulse,
  animationDuration: motion.duration.pulse,
  animationTimingFunction: motion.css.smoothOut,
  animationIterationCount: 'infinite',
} as const;

const styles = StyleSheet.create({
  list: { gap: space.sm },
  toggle: { alignSelf: 'center', minHeight: layout.touch, justifyContent: 'center', paddingHorizontal: space.md },
  stack: { position: 'relative' },
  /** Room above the front card for the folded edge. */
  stackWithPeek: { paddingTop: space.sm },
  peek: { position: 'absolute', left: 0, right: 0, top: space.sm, bottom: 0, borderRadius: radius.card, backgroundColor: colors.card, borderWidth: layout.hairline, borderColor: colors.hairline, overflow: 'hidden' },
  peekRest: { opacity: motion.foldOpacity, transform: [{ translateY: -space.sm }, { scale: motion.scale.fold }] },
  hidden: { opacity: 0 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.card,
    backgroundColor: colors.card,
    borderWidth: layout.hairline,
    borderColor: colors.hairline,
  },
  tile: { width: space.x3, height: space.x3, borderRadius: radius.md, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' },
  tileLive: { backgroundColor: colors.step.liveBg },
  tileFailed: { backgroundColor: colors.status.error.bg },
  ring: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.md, borderWidth: layout.hairline, borderColor: colors.step.live },
  body: { flex: 1, minWidth: 0 },
});
