import { StyleSheet, View, useWindowDimensions } from 'react-native';
import type { ImageSource } from 'expo-image';
import { colors, layout, radius, space } from '@/theme';
import { formatINR, formatUSDC } from '@/lib/format';
import { Avatar } from '../primitives/Avatar';
import { Card } from '../primitives/Card';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { VerifiedBadge } from '../primitives/VerifiedBadge';

export type MerchantInfo = {
  name?: string;
  upiId: string;
  category?: string;
  logo?: ImageSource | number;
  initials?: string;
  verified?: boolean;
  upiHandle?: string;
  providerName?: string;
  bankName?: string;
  bankConfidence?: 'high' | 'medium' | 'low' | 'unknown';
  amount?: number;
  currency?: string;
};

/** Large merchant identity at the top of the pay flow: logo · serif name · UPI ID · category/bank. */
export function MerchantHeader({ merchant, align = 'left', eyebrow }: { merchant: MerchantInfo; align?: 'left' | 'center'; eyebrow?: string }) {
  const center = align === 'center';
  const bankOrProvider = merchant.bankName ?? merchant.providerName;
  const displayName = merchant.name || merchant.upiId;
  return (
    <View style={[styles.header, center && styles.center]}>
      <Avatar source={merchant.logo} initials={merchant.initials} size={layout.avatarLg + space.xl} />
      <View style={[styles.headerText, center && styles.center]}>
        {eyebrow ? <Text variant="body" tone="secondary">{eyebrow}</Text> : null}
        <View style={styles.nameRow}>
          <Text variant="serifName" style={styles.name} accessibilityRole="header" numberOfLines={2}>{displayName}</Text>
          {merchant.verified && <VerifiedBadge size={22} />}
        </View>
        <Text variant="body" tone="secondary" numberOfLines={1} ellipsizeMode="middle">{merchant.upiId}</Text>
        {bankOrProvider ? <Text variant="caption" tone="secondary">{bankOrProvider}</Text> : null}
      </View>
    </View>
  );
}

/** "Food & Beverage, UPI merchant" strip, enriched with detected bank/provider when available. */
export function CategoryStrip({ category, provider, bankName }: { category?: string; provider?: string; bankName?: string }) {
  const bankDisplay = bankName ?? provider;
  return (
    <View style={styles.strip}>
      <Icon name="store" color={colors.text.primary} />
      <View style={styles.shrink}>
        <Text variant="bodyMedium">{category || 'UPI merchant'}</Text>
        <Text variant="caption" tone="secondary">
          {bankDisplay ? `${bankDisplay}, UPI merchant` : 'UPI merchant'}
        </Text>
      </View>
    </View>
  );
}

/** Compact merchant summary (Success, Receipt): identity left, amount right. */
export function MerchantCard({ merchant, inr, usdc, rate }: { merchant: MerchantInfo; inr?: number; usdc?: number; rate?: number }) {
  // Below ~380dp the amount column squeezes the name; stack it underneath instead.
  const narrow = useWindowDimensions().width < 380;
  return (
    <Card style={[styles.card, narrow && styles.cardNarrow]}>
      <View style={styles.identity}>
        <Avatar source={merchant.logo} initials={merchant.initials} size={narrow ? layout.avatarLg : layout.avatarLg + 8} />
        <View style={styles.cardMain}>
          <View style={styles.nameRow}>
            <Text variant="bodyLMedium" numberOfLines={2} style={styles.shrink}>{merchant.name}</Text>
            {merchant.verified && <VerifiedBadge size={16} />}
          </View>
          <Text variant="caption" tone="secondary" numberOfLines={1} ellipsizeMode="middle">{merchant.upiId}</Text>
          <Text variant="micro" tone="secondary">{merchant.category}, UPI merchant</Text>
        </View>
      </View>
      {inr !== undefined && (
        <View style={narrow ? styles.cardEndNarrow : styles.cardEnd}>
          <Text variant="amountM" style={styles.cardAmount} numberOfLines={1}>{formatINR(inr)}</Text>
          {usdc !== undefined && <Text variant="caption" tone="secondary">{formatUSDC(usdc)}</Text>}
          {rate !== undefined && <Text variant="micro" tone="secondary">1 USDC = ₹{rate.toFixed(2)}</Text>}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { gap: space.sm },
  center: { alignItems: 'center' },
  headerText: { gap: space.xxs },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  name: { flexShrink: 1 },
  shrink: { flexShrink: 1 },
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.tile,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  card: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  cardNarrow: { flexDirection: 'column', alignItems: 'stretch' },
  identity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  cardEndNarrow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: space.sm, paddingTop: space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  cardMain: { flex: 1, gap: 2 },
  cardEnd: { alignItems: 'flex-end', gap: 2, flexShrink: 0 },
  cardAmount: { fontSize: 22, lineHeight: 28 },
});
