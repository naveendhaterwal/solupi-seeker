import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  AppHeader,
  BalanceCard,
  Card,
  ChipGroup,
  DetailRow,
  Divider,
  EmptyState,
  MerchantHeader,
  ReceiptCard,
  Screen,
  SectionHeader,
  Text,
  TransactionRow,
  type MerchantInfo,
} from '@/components';
import { RATE } from '@/data/mock';
import { formatINR, formatUSDC } from '@/lib/format';
import { colors, radius, space } from '@/theme';

// Extreme data test fixtures
const LONG_SHOP_NAME = 'Shri Balaji Supermarket and Organic Whole Foods Provision Store Limited';
const LONG_UPI_ID = 'kumargeneralstorelongname2026@okhdfcbank';

const extremeMerchant: MerchantInfo = {
  name: LONG_SHOP_NAME,
  upiId: LONG_UPI_ID,
  category: 'Supermarket and Organic Provisions',
  initials: 'SB',
  verified: true,
  bankName: 'HDFC Bank Limited',
};

const AMOUNTS = [1, 99999.99, 1000000];

type ViewMode = 'all' | 'empty' | 'one' | 'thousand' | 'lengths';

export default function BreakUiScreen() {
  const [mode, setMode] = useState<ViewMode>('all');

  return (
    <Screen header={<AppHeader title="Break UI" />}>
      <View style={styles.body}>
        <ChipGroup
          options={[
            { value: 'all', label: 'All cases' },
            { value: 'empty', label: 'Empty list' },
            { value: 'one', label: '1 payment' },
            { value: 'thousand', label: '1,000 payments' },
            { value: 'lengths', label: 'Extreme text' },
          ]}
          value={mode}
          onChange={(v) => setMode(v as ViewMode)}
        />

        {/* 1. Zero balance proof */}
        {(mode === 'all' || mode === 'empty') && (
          <Section title="0 USDC balance (Home & Wallet)">
            <BalanceCard
              inr={0}
              usdc={0}
              rate={RATE}
              network="Devnet"
              hidden={false}
              loaded={true}
              onToggleHidden={() => {}}
            />
          </Section>
        )}

        {/* 2. Empty list proof */}
        {(mode === 'all' || mode === 'empty') && (
          <Section title="Empty payment list (Activity & Home)">
            <SectionHeader title="Recent payments" />
            <EmptyState icon="receipt" title="No payments yet" body="Payments you make with SolUPI show up here." />
          </Section>
        )}

        {/* 3. Exactly one payment proof (plural string verification: 1 payment) */}
        {(mode === 'all' || mode === 'one') && (
          <Section title="Single payment (Activity search: '1 payment')">
            <Text variant="caption" tone="secondary" style={styles.counter}>
              1 payment matching “grocery”
            </Text>
            <View style={styles.cardWrap}>
              <TransactionRow
                title="Neighborhood Grocery"
                subtitle="grocery@oksbi"
                meta="Today, 10:24 AM"
                amountInr={250}
                usdc={2.79}
                initials="NG"
              />
            </View>
          </Section>
        )}

        {/* 4. 1,000 payments count proof */}
        {(mode === 'all' || mode === 'thousand') && (
          <Section title="1,000 payments count (Activity search)">
            <Text variant="caption" tone="secondary" style={styles.counter}>
              1,000 payments matching “all”
            </Text>
            <View style={styles.cardWrap}>
              <TransactionRow
                title="Example Store"
                subtitle="shop@okaxis"
                meta="Today, 09:12 AM"
                amountInr={100}
                usdc={1.12}
                initials="ES"
              />
              <Divider inset={space.md} />
              <TransactionRow
                title="Neighborhood Grocery"
                subtitle="grocery@oksbi"
                meta="Yesterday, 04:30 PM"
                amountInr={540}
                usdc={6.03}
                initials="NG"
              />
              <Divider inset={space.md} />
              <Text variant="caption" tone="secondary" align="center" style={styles.morePad}>
                + 998 older payments
              </Text>
            </View>
          </Section>
        )}

        {/* 5. 60-character shop name, 40-character UPI ID, extreme amounts */}
        {(mode === 'all' || mode === 'lengths') && (
          <>
            <Section title="Extreme lengths & amounts (Review payment screen)">
              <MerchantHeader merchant={extremeMerchant} />
              <Card style={styles.reviewAmounts}>
                {AMOUNTS.map((amt) => (
                  <View key={amt} style={styles.amountProofRow}>
                    <Text variant="body" tone="secondary">Amount</Text>
                    <Text variant="amountXL" numberOfLines={1}>{formatINR(amt)}</Text>
                    <DetailRow label="You pay" value={formatUSDC(amt / RATE)} emphasis />
                    <Divider />
                  </View>
                ))}
              </Card>
            </Section>

            <Section title="Extreme lengths & amounts (Activity rows)">
              <View style={styles.cardWrap}>
                {AMOUNTS.map((amt, idx) => (
                  <View key={amt}>
                    {idx > 0 && <Divider inset={space.md} />}
                    <TransactionRow
                      title={LONG_SHOP_NAME}
                      subtitle={LONG_UPI_ID}
                      meta="Today, 02:45 PM"
                      amountInr={amt}
                      usdc={amt / RATE}
                      initials="SB"
                    />
                  </View>
                ))}
              </View>
            </Section>

            <Section title="Receipt with extreme data">
              <ReceiptCard
                merchant={extremeMerchant}
                inr={1000000}
                usdc={1000000 / RATE}
                date="28 Oct 2026"
                time="10:14 AM"
                lines={[
                  { label: 'USDC paid', value: formatUSDC(1000000 / RATE) },
                  { label: 'Exchange rate', value: `₹${RATE.toFixed(2)} / USDC` },
                  { label: 'Network', value: 'Solana (devnet)' },
                  { label: 'UPI Transaction ID', value: 'UPI100000000000987654321', copyable: true },
                  { label: 'Solana transaction', value: '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU92Lm', copyable: true },
                  { label: 'Payment method', value: 'SolUPI wallet' },
                ]}
              />
            </Section>
          </>
        )}
      </View>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="section">{title}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.xl, paddingBottom: space.xxl },
  section: { gap: space.md },
  counter: { paddingVertical: space.xxs },
  cardWrap: {
    backgroundColor: colors.card,
    borderRadius: radius.card,
    padding: space.md,
    gap: space.xs,
  },
  morePad: { paddingVertical: space.sm },
  reviewAmounts: { gap: space.sm },
  amountProofRow: { gap: space.xxs, paddingVertical: space.xs },
});
