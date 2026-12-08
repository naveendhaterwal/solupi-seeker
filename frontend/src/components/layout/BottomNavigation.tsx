import { StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, space, type IconName } from '@/theme';
import { Icon } from '../primitives/Icon';
import { Touchable } from '../primitives/Touchable';

export type NavKey = 'wallet' | 'swap' | 'home' | 'activity' | 'profile';

export const NAV_ITEMS: { key: NavKey; label: string; icon: IconName }[] = [
  { key: 'wallet', label: 'Wallet', icon: 'wallet' },
  { key: 'swap', label: 'Swap', icon: 'swap' },
  { key: 'home', label: 'Pay', icon: 'scan' },
  { key: 'activity', label: 'Activity', icon: 'activity' },
  { key: 'profile', label: 'Profile', icon: 'profile' },
];

type Props = {
  active: NavKey;
  onSelect: (key: NavKey) => void;
  /** Hold the Pay disc (from any tab) to open the QR scanner straight away, as in Slice. */
  onScan?: () => void;
};

/**
 * BottomNavigation per Phase 1 spec (Slice style):
 * - 5 floating discs: Wallet · Swap · [Pay] · Activity · Profile.
 * - No labels.
 * - Inactive side tabs: 46pt disc in navDisc with light icon.
 * - Active side tab: 46pt white disc with ink icon.
 * - Pay: 64pt orange disc with ink scan icon.
 *   On Pay screen it has a 3pt white ring, and tapping it pushes /pay/scan.
 *   Holding it opens the scanner from any tab.
 */
export function BottomNavigation({ active, onSelect, onScan }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
      {NAV_ITEMS.map((item) => {
        const isPay = item.key === 'home';
        const isSelected = item.key === active;

        if (isPay) {
          return (
            <Touchable
              key={item.key}
              onPress={() => onSelect('home')}
              onLongPress={
                onScan &&
                (() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                  onScan();
                })
              }
              accessibilityRole="tab"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel="Pay"
              accessibilityHint={onScan ? 'Hold to scan a UPI QR code' : undefined}
              accessibilityActions={onScan ? [{ name: 'longpress', label: 'Scan a UPI QR code' }] : undefined}
              onAccessibilityAction={(e) => e.nativeEvent.actionName === 'longpress' && onScan?.()}
              style={[styles.paySlot]}
            >
              <View style={[styles.payDisc, isSelected && styles.payDiscActiveRing]}>
                <Icon name="scan" size={28} color={colors.action.onPrimary} />
              </View>
            </Touchable>
          );
        }

        const discBg = isSelected ? colors.nav.activeBg : colors.navDisc;
        const iconColor = isSelected ? colors.nav.onActiveDisc : colors.text.primary;

        return (
          <Touchable
            key={item.key}
            onPress={() => onSelect(item.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSelected }}
            accessibilityLabel={item.label}
            style={styles.sideSlot}
          >
            <View style={[styles.sideDisc, { backgroundColor: discBg }]}>
              <Icon name={item.icon} size={22} color={iconColor} />
            </View>
          </Touchable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingTop: space.xs,
    backgroundColor: colors.bg,
  },
  sideSlot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideDisc: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paySlot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  payDisc: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.action.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payDiscActiveRing: {
    borderWidth: 3,
    borderColor: colors.selected.border,
  },
});
