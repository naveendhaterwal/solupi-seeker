import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, motion, radius, shadows, space, type IconName } from '@/theme';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';

type ToastData = { id: number; message: string; icon: IconName };
type ToastApi = { show: (message: string, icon?: IconName) => void };

const ToastContext = createContext<ToastApi>({ show: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

/** One toast at a time, top-anchored white pill with ink icon and text (screens 36, 37, 41), 2.2s. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastData | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();

  const show = useCallback((message: string, icon: IconName = 'checkCircle') => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: Date.now(), message, icon });
    timer.current = setTimeout(() => setToast(null), 2200);
  }, []);

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      <View style={[styles.host, { top: Math.max(insets.top, space.md) + space.xs }]}>
        {toast && (
          <Animated.View key={toast.id} entering={motion.toastIn} exiting={motion.toastOut} style={styles.toast} accessibilityLiveRegion="polite">
            <Icon name={toast.icon} color={colors.action.onPrimary} size="sm" />
            <Text variant="label" style={styles.toastText}>{toast.message}</Text>
          </Animated.View>
        )}
      </View>
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 0, right: 0, alignItems: 'center', pointerEvents: 'none', zIndex: 9999 },
  // Absolute, so a new toast and the previous one's exit overlap instead of stacking and jumping.
  toast: {
    position: 'absolute',
    top: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.lg,
    paddingVertical: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    ...shadows.raised,
  },
  toastText: {
    color: colors.action.onPrimary,
  },
});
