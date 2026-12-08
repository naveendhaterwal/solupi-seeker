import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Defs, RadialGradient, LinearGradient, Stop, Rect } from 'react-native-svg';
import { colors, fonts, logos, radius, space } from '@/theme';
import { formatINR, formatUSDC } from '@/lib/format';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';
import { Icon } from '../primitives/Icon';
import { VerifiedBadge } from '../primitives/VerifiedBadge';
import { TiltSurface } from '../motion/TiltSurface';

type Props = {
  name: string;
  solName: string;
  usdc: number;
  inr: number;
  onQrPress?: () => void;
  verified?: boolean;
  loaded?: boolean;
};

/** Wallet identity card per Phase 2: gradient card matching BalanceCard, radius 28, all text lower 60%. */
export function WalletCard({ name, solName, usdc, inr, onQrPress, verified = true, loaded = true }: Props) {
  return (
    <TiltSurface style={styles.card}>
      <Svg style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="walRadial" cx="50%" cy="0%" rx="60%" ry="90%" fx="50%" fy="0%">
            <Stop offset="0%" stopColor={colors.balanceCard.stop0} />
            <Stop offset="35%" stopColor={colors.balanceCard.stop35} />
            <Stop offset="70%" stopColor={colors.balanceCard.stop70} />
            <Stop offset="100%" stopColor={colors.balanceCard.stop100} />
          </RadialGradient>
          <LinearGradient id="walLinear" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="45%" stopColor={colors.balanceCard.scrimStart} stopOpacity="0" />
            <Stop offset="100%" stopColor={colors.balanceCard.scrimEnd} stopOpacity="0.6" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#walRadial)" />
        <Rect width="100%" height="100%" fill="url(#walLinear)" />
      </Svg>

      <View style={styles.top}>
        <Image source={logos.solana} style={styles.logo} accessible={false} />
        <View style={styles.flex}>
          <View style={styles.nameRow}>
            <Text variant="bodyLMedium" tone="onDark">{name}</Text>
            {verified && <VerifiedBadge size={18} />}
          </View>
          <Text variant="caption" tone="onDarkSecondary">{solName}</Text>
        </View>
        {onQrPress && (
          <Touchable onPress={onQrPress} feedback="opacity" accessibilityLabel="Show wallet QR" hitSlop={12}>
            <Icon name="qr" color={colors.balanceCard.icon} />
          </Touchable>
        )}
      </View>

      <View style={styles.bottom}>
        <Text style={styles.usdcHero}>{loaded ? formatUSDC(usdc) : '- USDC'}</Text>
        <Text style={styles.inrSub}>{loaded ? `≈ ${formatINR(inr)}` : '≈ ₹ -'}</Text>
      </View>
    </TiltSurface>
  );
}

const styles = StyleSheet.create({
  card: {
    height: 190,
    borderRadius: radius.hero,
    overflow: 'hidden',
    padding: space.lg,
    justifyContent: 'space-between',
    backgroundColor: colors.balanceCard.fallbackBg,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  logo: { width: 44, height: 44 },
  flex: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  bottom: { gap: space.xxs, justifyContent: 'flex-end' },
  usdcHero: {
    fontFamily: fonts.sora,
    fontVariant: ['tabular-nums'],
    fontSize: 28,
    lineHeight: 34,
    color: colors.balanceCard.textPrimary,
    fontWeight: '600',
  },
  inrSub: {
    fontFamily: fonts.sora,
    fontVariant: ['tabular-nums'],
    fontSize: 16,
    lineHeight: 22,
    color: colors.balanceCard.textSecondary,
  },
});
