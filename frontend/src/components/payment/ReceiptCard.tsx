import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { colors, radius, space } from '@/theme';
import { formatINR, formatUSDC } from '@/lib/format';
import { Text } from '../primitives/Text';
import { DetailRow } from '../lists/DetailRow';
import { Touchable } from '../primitives/Touchable';
import type { SummaryLine } from '../money/PaymentSummary';
import type { MerchantInfo } from './MerchantCard';

type Props = {
  merchant: MerchantInfo;
  inr: number;
  usdc: number;
  date: string;
  time: string;
  lines: SummaryLine[];
  /** What left the wallet ("290,103.09 test BONK"). Defaults to the USDC amount. */
  paidWith?: string;
  proofUrl?: string | null;
  onProofPress?: () => void;
};

/**
 * Receipt card matching Figma prototype screen 15:
 * merchant · large rupee amount · crypto amount · breakdown lines.
 */
export function ReceiptCard({ merchant, inr, usdc, lines, paidWith, proofUrl, onProofPress }: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.heroSection}>
        <Text variant="bodyL" color={colors.text.primary} numberOfLines={1}>
          {merchant.name}
        </Text>
        <Text variant="amountHero" color={colors.text.primary} style={styles.heroAmount}>
          {formatINR(inr)}
        </Text>
        <Text variant="body" color={colors.text.secondary}>
          {paidWith ?? formatUSDC(usdc)}
        </Text>
      </View>

      <View style={styles.lines}>
        {/* DetailRow, like every other label/value list: long values shrink and copy icons stay inside the card. */}
        {lines.map((l) => (
          <DetailRow key={l.label} label={l.label} value={l.value} sub={l.sub} copyable={l.copyable} copyValue={l.copyValue} />
        ))}

        {proofUrl ? (
          <View style={styles.proofRow}>
            <Text variant="body" color={colors.text.secondary}>
              Payment proof
            </Text>
            <Touchable
              onPress={onProofPress}
              accessibilityRole="button"
              accessibilityLabel="Payment proof screenshot, opens full screen"
            >
              <Image
                source={{ uri: proofUrl }}
                style={styles.proofThumbnail}
                contentFit="cover"
              />
            </Touchable>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: space.lg,
    gap: space.xl,
  },
  heroSection: {
    gap: space.xs,
  },
  heroAmount: {
    marginTop: space.xxs,
  },
  lines: {
    gap: space.xs,
  },
  proofRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  proofThumbnail: {
    width: 64,
    height: 64,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    overflow: 'hidden',
  },
});
