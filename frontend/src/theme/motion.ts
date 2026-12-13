import { Easing as RNEasing } from 'react-native';
import { Easing, FadeIn, FadeOut, Keyframe, ReduceMotion, SlideInDown, SlideOutDown, css as reanimatedCss, cubicBezier, type WithSpringConfig } from 'react-native-reanimated';

/**
 * Motion tokens, ported from transitions.dev (transitions-polish scale).
 * Every animation in the app reads from here — no ad-hoc timings.
 *
 * Doctrine (from the skill):
 *  - Open/enter is an invitation, close/exit gets out of the way (exits are faster).
 *  - Overshoot belongs to entrances only; never bounce a close.
 *  - Total stagger stays under ~300ms so the tail never lags.
 *  - Everything honours the OS "reduce motion" setting.
 *
 * CSS `filter: blur()` from the recipes isn't animatable natively, so blur
 * steps are dropped; opacity carries the softness instead.
 */
export const duration = {
  stagger: 40,
  micro: 80,
  quick: 150,
  fast: 250,
  medium: 350,
  slow: 400,
  verySlow: 500,
  scannerSweep: 2200,
  /** One turn of a loading arc. */
  spin: 3200,
  /** One cycle of an ambient loading loop (dots, skeleton). */
  loop: 4000,
  /** One quiet pulse of the live payment step's ring. */
  pulse: 1400,
  /** How long each finished step stays in front before the next one rises over it. */
  stepHold: 1400,
  /** Beat on "Payment complete" before the receipt opens, so the last step is seen. */
  handoff: 1200,
} as const;

export const ease = {
  /** Surfaces, opens, closes, slides, resizes. The default. */
  smoothOut: Easing.bezier(0.22, 1, 0.36, 1),
  inOut: Easing.inOut(Easing.ease),
  out: Easing.out(Easing.ease),
  linear: Easing.linear,
  /** Badge / number pop entrance. */
  bounce: Easing.bezier(0.34, 1.36, 0.64, 1),
  /** Success-check Y-bob. */
  bob: Easing.bezier(0.34, 1.35, 0.64, 1),
  /** Digit pop-in. */
  digit: Easing.bezier(0.34, 1.45, 0.64, 1),
} as const;

/** The same curves for Reanimated 4 CSS transitions (style-driven, run natively). */
export const css = {
  smoothOut: cubicBezier(0.22, 1, 0.36, 1),
  bounce: cubicBezier(0.34, 1.36, 0.64, 1),
  inOut: 'ease-in-out' as const,
} as const;

export const distance = {
  /** Selected-chip lift. */
  lift: 2,
  micro: 4,
  /** How far a commit button's face sinks onto its edge when pressed (CRED-style plunk). */
  plunk: 4,
  small: 6,
  base: 8,
  medium: 12,
  toast: 16,
  large: 30,
  /** Success check's Y-bob start. */
  success: 40,
} as const;

export const scale = {
  large: 0.96,
  medium: 0.97,
  small: 0.98,
  tiny: 0.99,
  /** Framer-style whileTap on buttons and tiles. */
  press: 0.97,
  /** Smallest an entering element starts at (never scale 0). */
  enter: 0.9,
  /** A finished step folding back behind the next one. */
  fold: 0.94,
  /** The live step's ring at the end of one pulse. */
  pulse: 1.35,
} as const;

/** Opacity of a step card folded back behind the front one (its content is hidden; only its edge shows). */
export const foldOpacity = 0.6;

/** Physical springs for direct manipulation (Framer-Motion feel). */
export const spring = {
  /** Release after press: quick settle with a hint of overshoot. */
  release: { damping: 14, stiffness: 380, mass: 0.6 } satisfies WithSpringConfig,
  /** Card tilt following the finger. */
  follow: { damping: 20, stiffness: 260, mass: 0.7 } satisfies WithSpringConfig,
  /** Card tilt returning to rest: softer, springier (hover-out rule). */
  settle: { damping: 9, stiffness: 160, mass: 0.8 } satisfies WithSpringConfig,
  /** BottomSheet spring dismissal & settle. */
  sheet: { duration: 300, dampingRatio: 0.8 } satisfies WithSpringConfig,
} as const;

export const sheet = {
  dismissVelocity: 500,
} as const;

/** Delay for the i-th item of a staggered group, capped so the tail never lags. */
export function staggerDelay(index: number, step: number = duration.stagger, cap = 240) {
  return Math.min(index * step, cap);
}

const RM = ReduceMotion.System;

type Frame = { opacity: number; translateY?: number; scale?: number; rotate?: string };

/**
 * Builds a from→to entrance. Keyframe (not FadeIn) so transforms actually
 * animate back to rest; easing sits on the destination frame per Reanimated.
 */
function enter(from: Frame, ms: number, easing: (typeof ease)[keyof typeof ease], delay = 0) {
  const t = (f: Frame) => [{ translateY: f.translateY ?? 0 }, { scale: f.scale ?? 1 }, { rotate: f.rotate ?? '0deg' }];
  return new Keyframe({
    0: { opacity: from.opacity, transform: t(from) },
    100: { opacity: 1, transform: t({ opacity: 1 }), easing },
  })
    .duration(ms)
    .delay(delay)
    .reduceMotion(RM);
}

/**
 * In-place swaps (text #04, icon #09, number #02) live in components/motion/Swap,
 * driven by shared values so they never leave layout flow.
 */

/** Toast: rise 16px + 0.97 scale; open 350ms, close 250ms. */
export const toastIn = enter({ opacity: 0, translateY: distance.toast, scale: scale.medium }, duration.medium, ease.smoothOut);
export const toastOut = FadeOut.duration(duration.fast).reduceMotion(RM);

/** Bottom sheet (panel reveal): open 400ms, close 350ms, smooth-out both ways. */
export const sheetIn = SlideInDown.duration(duration.slow).easing(ease.smoothOut).reduceMotion(RM);
export const sheetOut = SlideOutDown.duration(duration.medium).easing(ease.smoothOut).reduceMotion(RM);
export const scrimIn = FadeIn.duration(duration.fast).reduceMotion(RM);
export const scrimOut = FadeOut.duration(duration.fast).reduceMotion(RM);

/**
 * CSS-animation keyframes (Reanimated 4). Used for one-shot mount entrances:
 * they run natively, never take the element out of layout flow (unlike layout
 * animations on web), and play once — re-renders don't restart them.
 */
export const keyframes = {
  /** transitions.dev #08 page side-by-side: the entering page slides 8 px from the right and fades in. */
  page: reanimatedCss.keyframes({
    from: { opacity: 0, transform: [{ translateX: distance.base }] },
    to: { opacity: 1, transform: [{ translateX: 0 }] },
  }),
  /** texts-reveal: rise 12px + fade. */
  rise: reanimatedCss.keyframes({
    from: { opacity: 0, transform: [{ translateY: distance.medium }] },
    to: { opacity: 1, transform: [{ translateY: 0 }] },
  }),
  /** Onboarding step row: short rise + fade (ChatGPT/CRED restraint: transform + opacity only). */
  step: reanimatedCss.keyframes({
    from: { opacity: 0, transform: [{ translateY: distance.base }] },
    to: { opacity: 1, transform: [{ translateY: 0 }] },
  }),
  /** Onboarding visual settling into place: 0.97 → 1 with a fade. */
  settle: reanimatedCss.keyframes({
    from: { opacity: 0, transform: [{ scale: scale.medium }] },
    to: { opacity: 1, transform: [{ scale: 1 }] },
  }),
  /** Selected chip: 2dp lift + fade. */
  lift: reanimatedCss.keyframes({
    from: { opacity: 0, transform: [{ translateY: distance.lift }] },
    to: { opacity: 1, transform: [{ translateY: 0 }] },
  }),
  /** A finished step folds back: moves up, shrinks, dims; the next step then rises over it. */
  foldBack: reanimatedCss.keyframes({
    from: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] },
    to: { opacity: foldOpacity, transform: [{ translateY: -distance.medium }, { scale: scale.fold }] },
  }),
  /** The folded card's content leaves first, so it never shows through the card rising over it. */
  fadeOut: reanimatedCss.keyframes({
    from: { opacity: 1 },
    to: { opacity: 0 },
  }),
  /** Live step ring: one soft expanding pulse, looped. */
  pulse: reanimatedCss.keyframes({
    from: { opacity: foldOpacity, transform: [{ scale: 1 }] },
    to: { opacity: 0, transform: [{ scale: scale.pulse }] },
  }),
  /** success-check: fade + rotate upright + Y-bob. */
  success: reanimatedCss.keyframes({
    from: { opacity: 0, transform: [{ translateY: distance.success }, { rotate: '-12deg' }, { scale: scale.enter }] },
    to: { opacity: 1, transform: [{ translateY: 0 }, { rotate: '0deg' }, { scale: 1 }] },
  }),
} as const;

/**
 * Tab switch (transitions.dev #08 page side-by-side). Bottom tabs animate with React Native's own
 * Animated, which needs RN's Easing, not Reanimated's; same smooth-out curve, same 250 ms.
 */
export const tabTransition = {
  animation: 'timing',
  config: { duration: duration.fast, easing: RNEasing.bezier(0.22, 1, 0.36, 1) },
} as const;
