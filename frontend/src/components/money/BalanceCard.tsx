import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, LinearGradient, Stop, Rect } from 'react-native-svg';
import type { SharedValue } from 'react-native-reanimated';
import { colors, fonts, radius, space } from '@/theme';
import { TiltSurface } from '../motion/TiltSurface';
import { Swap } from '../motion/Swap';
import { formatINR, formatUSDC } from '@/lib/format';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';

type Action = { label: string; icon: 'add' | 'send' | 'receive'; onPress?: () => void };

type Props = {
  inr: number;
  usdc: number;
  rate: number;
  network: string;
  onNetworkPress?: () => void;
  actions?: [Action, Action];
  hidden: boolean;
  onToggleHidden: () => void;
  loaded?: boolean;
  scrollY?: SharedValue<number>;
};

/**
 * Gradient balance card per Phase 2 & docs/concepts/home-scan.html:
 * SVG RadialGradient + LinearGradient scrim, radius 28, text in lower 60%,
 * translucent white pills with black labels.
 */
export function BalanceCard({ inr, usdc, rate, network, onNetworkPress, actions, hidden, onToggleHidden, loaded = true }: Props) {
  return (
    <TiltSurface style={styles.card}>
      <Svg style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="balRadial" cx="50%" cy="0%" rx="60%" ry="90%" fx="50%" fy="0%">
            <Stop offset="0%" stopColor={colors.balanceCard.stop0} />
            <Stop offset="35%" stopColor={colors.balanceCard.stop35} />
            <Stop offset="70%" stopColor={colors.balanceCard.stop70} />
            <Stop offset="100%" stopColor={colors.balanceCard.stop100} />
          </RadialGradient>
          <LinearGradient id="balLinear" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="45%" stopColor={colors.balanceCard.scrimStart} stopOpacity="0" />
            <Stop offset="100%" stopColor={colors.balanceCard.scrimEnd} stopOpacity="0.6" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#balRadial)" />
        <Rect width="100%" height="100%" fill="url(#balLinear)" />
      </Svg>

      <View style={styles.top}>
        <Touchable onPress={onNetworkPress} feedback="opacity" accessibilityLabel={`Network ${network}`} style={styles.chip}>
          <Text variant="captionMedium" style={styles.chipText}>
            {`Solana wallet · ${network}`}
          </Text>
        </Touchable>
        <Touchable onPress={onToggleHidden} feedback="opacity" accessibilityLabel={hidden ? 'Show balance' : 'Hide balance'} hitSlop={12} style={styles.eyeBtn}>
          <Swap swapKey={hidden} kind="icon">
            <Icon name={hidden ? 'eyeOff' : 'eye'} size={18} color={colors.balanceCard.icon} />
          </Swap>
        </Touchable>
      </View>

      <View
        style={styles.bottom}
        accessible
        accessibilityLabel={
          hidden
            ? 'Balance hidden'
            : !loaded
              ? 'Loading balance'
              : `${formatINR(inr)}, ${formatUSDC(usdc)}`
        }
      >
        <Text style={styles.balanceLabel}>Balance</Text>
        <Swap swapKey={hidden ? 'hidden' : !loaded ? 'loading' : 'loaded'}>
          {hidden ? (
            <Text style={styles.amountHero}>₹ ••••••</Text>
          ) : !loaded ? (
            <Text style={styles.amountHero}>₹ -</Text>
          ) : (
            <Text style={styles.amountHero}>{formatINR(inr)}</Text>
          )}
        </Swap>

        <View style={styles.figuresRow}>
          <Text style={styles.usdcText}>
            {hidden ? '•••• USDC' : !loaded ? '- USDC' : formatUSDC(usdc)}
          </Text>
          {actions && (
            <View style={styles.actions}>
              {actions.map((a) => (
                <Touchable key={a.label} onPress={a.onPress} accessibilityLabel={a.label} style={styles.minip}>
                  <Icon name={a.icon} size={16} color={colors.balanceCard.pillLabel} />
                  <Text variant="button" style={styles.minipText}>
                    {a.label}
                  </Text>
                </Touchable>
              ))}
            </View>
          )}
        </View>
      </View>
    </TiltSurface>
  );
}

const styles = StyleSheet.create({
  card: {
    height: 208,
    borderRadius: radius.hero,
    overflow: 'hidden',
    padding: space.lg,
    justifyContent: 'space-between',
    backgroundColor: colors.balanceCard.fallbackBg,
  },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  chip: {
    backgroundColor: colors.balanceCard.chipBg,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  chipText: {
    color: colors.balanceCard.pillLabel,
    fontWeight: '600',
    fontSize: 12.5,
    lineHeight: 16,
  },
  eyeBtn: {
    padding: space.xxs,
  },
  bottom: {
    gap: 4,
    justifyContent: 'flex-end',
  },
  balanceLabel: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.balanceCard.textPrimary,
    opacity: 0.9,
    fontFamily: fonts.medium,
  },
  amountHero: {
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: -1,
    color: colors.balanceCard.textPrimary,
    fontFamily: fonts.figuresSemibold,
    fontVariant: ['tabular-nums'],
  },
  figuresRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  usdcText: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.balanceCard.textPrimary,
    fontWeight: '500',
    fontFamily: fonts.sora,
    fontVariant: ['tabular-nums'],
  },
  actions: {
    flexDirection: 'row',
    gap: space.sm,
  },
  minip: {
    backgroundColor: colors.balanceCard.pillBg,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  minipText: {
    color: colors.balanceCard.pillLabel,
    fontSize: 14,
    fontWeight: '600',
    fontFamily: fonts.semibold,
  },
});
