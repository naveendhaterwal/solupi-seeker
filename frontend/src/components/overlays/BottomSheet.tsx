import { useEffect, useState, type ReactNode } from 'react';
import { BackHandler, Dimensions, Keyboard, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming, Extrapolation } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, layout, motion, radius, space } from '@/theme';
import { Text } from '../primitives/Text';
import { Portal } from './Portal';

type Props = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
};

/** Drag further than this, or flick faster than dismissVelocity, to close. */
const DISMISS_DISTANCE = 120;

/**
 * Modal sheet with a grab handle. One shared value (`ty`) drives everything, so every motion is
 * interruptible and starts from wherever the sheet is (interrupt-ui):
 *  - open: springs up from off-screen (motion.spring.sheet);
 *  - close (Cancel, backdrop, Back, parent sets visible=false): eases down in duration.medium,
 *    faster than the open, then unmounts. It stays mounted until then, so the close is seen;
 *  - drag: follows the finger, flick or 120 px closes, a short drag springs back.
 * The backdrop's opacity is derived from `ty`, so it always matches the sheet's position.
 */
export function BottomSheet({ visible, onClose, title, children }: Props) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const screenH = Dimensions.get('screen').height;
  const windowH = Dimensions.get('window').height;
  const extraBottom = Platform.OS === 'android' ? Math.max(0, screenH - windowH) : 0;
  const ty = useSharedValue(height);
  // Mounted outlives `visible` by one close animation; cleared when the sheet is off-screen.
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (visible) {
      Keyboard.dismiss();
      ty.set(withSpring(0, motion.spring.sheet));
    } else {
      ty.set(withTiming(height, { duration: motion.duration.medium, easing: motion.ease.smoothOut }, (done) => {
        'worklet';
        if (done) scheduleOnRN(setMounted, false);
      }));
    }
  }, [visible, ty, height]);

  // Android back closes the sheet first (what Modal's onRequestClose used to do).
  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  // Lift the sheet above the keyboard. KeyboardAvoidingView can't measure inside an
  // edge-to-edge Android modal, so read the keyboard height directly.
  const [keyboard, setKeyboard] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', (e) => setKeyboard(e.endCoordinates.height));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboard(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // Worklets copy every value they capture to the UI thread. Capturing `motion` would copy the whole
  // object, including Easing.bezier instances that can't be copied (crash on native). Capture plain values only.
  const sheetSpring = motion.spring.sheet;
  const dismissVelocity = motion.sheet.dismissVelocity;

  const pan = Gesture.Pan()
    // Only claim clearly downward drags, so taps and inner scrolling still work.
    .activeOffsetY(12)
    .failOffsetX([-20, 20])
    .onUpdate((e) => {
      'worklet';
      ty.set(Math.max(0, e.translationY));
    })
    .onEnd((e) => {
      'worklet';
      if (e.translationY > DISMISS_DISTANCE || e.velocityY > dismissVelocity) {
        ty.set(
          withSpring(height, { ...sheetSpring, velocity: e.velocityY }, () => {
            scheduleOnRN(onClose);
          }),
        );
      } else {
        ty.set(withSpring(0, { ...sheetSpring, velocity: e.velocityY }));
      }
    });

  const sheetAnim = useAnimatedStyle(() => ({ transform: [{ translateY: ty.get() }] }));
  const scrimAnim = useAnimatedStyle(() => ({ opacity: interpolate(ty.get(), [0, height * 0.5], [1, 0], Extrapolation.CLAMP) }));

  const bottomInset = Math.max(insets.bottom, extraBottom, space.md);

  return (
    mounted ? (
      <Portal>
        <View style={StyleSheet.absoluteFill} pointerEvents={visible ? 'auto' : 'none'}>
          <View style={[styles.root, { paddingBottom: keyboard }]}>
            {/* Soft depth behind the sheet (antigravity, restrained): a light blur plus tint. */}
            <Animated.View style={[StyleSheet.absoluteFill, scrimAnim]}>
              <BlurView intensity={14} tint="dark" experimentalBlurMethod="dimezisBlurView" style={StyleSheet.absoluteFill} />
              <Pressable style={styles.scrim} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
            </Animated.View>
            {/* Outer layer owns the open/close slide, inner layer owns the drag,
                so the two transforms never fight. */}
            <Animated.View style={styles.sheetSlot}>
              <GestureDetector gesture={pan}>
                <Animated.View
                  style={[styles.sheet, { maxHeight: height * 0.9, paddingBottom: keyboard ? space.md : bottomInset }, sheetAnim]}
                  accessibilityViewIsModal
                >
                  <View style={styles.handle} accessibilityHint="Drag down to close" />
                  {title ? <Text variant="section" accessibilityRole="header" style={styles.title}>{title}</Text> : null}
                  {children}
                  <View style={styles.sheetSkirt} pointerEvents="none" />
                </Animated.View>
              </GestureDetector>
            </Animated.View>
          </View>
        </View>
      </Portal>
    ) : null
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { flex: 1, justifyContent: 'flex-end' },
  scrim: { flex: 1, backgroundColor: colors.overlay },
  sheetSlot: { width: '100%', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.raised,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: layout.screenX,
    paddingTop: space.sm,
    gap: space.md,
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    overflow: 'visible',
  },
  sheetSkirt: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '100%',
    height: 300,
    backgroundColor: colors.raised,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: radius.pill, backgroundColor: colors.grabber },
  title: { marginTop: space.xs },
});
