import { StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { colors, fonts, radius, space } from '@/theme';
import { formatUSDC } from '@/lib/format';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';
import { useToast } from '../feedback/Toast';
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
  const toast = useToast();

  const handleCopy = async (val: string) => {
    await Clipboard.setStringAsync(val);
    toast.show('Copied');
  };

  return (
    <View style={styles.card}>
      <View style={styles.heroSection}>
        <Text variant="bodyL" color={colors.text.primary} numberOfLines={1}>
          {merchant.name}
        </Text>
        <Text variant="amountHero" color={colors.text.primary} style={styles.heroAmount}>
          {`₹${inr.toFixed(2)}`}
        </Text>
        <Text variant="body" color={colors.text.secondary}>
          {paidWith ?? formatUSDC(usdc)}
        </Text>
      </View>

      <View style={styles.lines}>
        {lines.map((l) => (
          <View key={l.label} style={styles.lineRow}>
            <Text variant="body" color={colors.text.secondary}>
              {l.label}
            </Text>
            {l.copyable ? (
              <Touchable
                onPress={() => handleCopy(l.copyValue ?? l.value)}
                accessibilityRole="button"
                accessibilityLabel={l.accessibilityLabel ?? `${l.label} ${l.value}, double tap to copy`}
              >
                <Text variant="bodyMedium" color={colors.text.primary} align="right" style={styles.lineValue}>
                  {l.value}
                </Text>
              </Touchable>
            ) : (
              <View style={styles.lineEnd}>
                <Text variant="bodyMedium" color={colors.text.primary} align="right" style={styles.lineValue}>
                  {l.value}
                </Text>
                {l.sub ? (
                  <Text variant="caption" color={colors.text.secondary} align="right">
                    {l.sub}
                  </Text>
                ) : null}
              </View>
            )}
          </View>
        ))}

        {proofUrl ? (
          <View style={styles.lineRow}>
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
    gap: space.md,
  },
  lineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  lineEnd: {
    alignItems: 'flex-end',
    gap: space.xxs,
  },
  lineValue: {
    fontFamily: fonts.medium,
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
