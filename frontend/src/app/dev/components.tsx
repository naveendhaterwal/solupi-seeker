import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  AccountRow,
  ActionTile,
  AmountDisplay,
  AmountInput,
  AppHeader,
  BalanceCard,
  BottomNavigation,
  Button,
  CategoryStrip,
  ChipGroup,
  ConfirmationSheet,
  DetailRow,
  Divider,
  EmptyState,
  ErrorState,
  FilterButton,
  IconButton,
  InfoBanner,
  LoadingSkeleton,
  MerchantCard,
  MerchantHeader,
  NumericKeypad,
  PayFromRow,
  PaymentSummary,
  ProgressTimeline,
  StepStack,
  type StackStep,
  QRCodeCard,
  QuoteCard,
  ReceiptCard,
  ScannerFrame,
  Screen,
  SearchField,
  SectionHeader,
  SettingRow,
  StatusBadge,
  SuccessState,
  Text,
  TextButton,
  TokenRow,
  TransactionRow,
  WalletCard,
  applyBackspace,
  applyKey,
  useToast,
  type MerchantInfo,
  type NavKey,
} from '@/components';
import { colors, logos, radius, space } from '@/theme';
import { inrToUsdc } from '@/lib/format';

const RATE = 89.45;
const shopA: MerchantInfo = { name: 'Example Store', upiId: 'shop@okaxis', category: 'General Store', initials: 'ES', verified: true };
const shopB: MerchantInfo = { name: 'Neighborhood Grocery', upiId: 'grocery@oksbi', category: 'Groceries', initials: 'NG', verified: false };

/** Internal gallery: every reusable component, in its states. */
/** Gallery only: steps the stack through crypto sent → paying the shop → complete. */
function StepStackDemo() {
  const [n, setN] = useState(1);
  const all: StackStep[] = [
    { key: 'crypto', icon: 'swap', title: 'Paid 2.7778 JUP', detail: 'Swapped to 0.56 USDC on Solana', state: 'done' },
    n >= 3
      ? { key: 'upi', icon: 'store', title: 'Rupees sent over UPI', detail: 'Bank reference on your receipt', state: 'done' }
      : { key: 'upi', icon: 'store', title: 'Paying the shop over UPI', detail: 'Usually within 5 minutes', state: 'active' },
    { key: 'done', icon: 'verified', title: 'Payment complete', detail: 'Opening your receipt', state: 'done' },
  ];
  return (
    <View style={{ gap: space.md }}>
      <StepStack steps={all.slice(0, n)} />
      <Button label={n < 3 ? 'Next step' : 'Reset'} kind="secondary" onPress={() => setN(n < 3 ? n + 1 : 1)} />
    </View>
  );
}

export default function ComponentsScreen() {
  const [amount, setAmount] = useState('100');
  const [tab, setTab] = useState<'all' | 'paid' | 'received' | 'pending'>('all');
  const [q, setQ] = useState('');
  const [nav, setNav] = useState<NavKey>('home');
  const [notif, setNotif] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const toast = useToast();

  return (
    <Screen header={<AppHeader title="Examples" trailing={{ icon: 'more', label: 'More' }} />}>
      <Block title="Buttons">
        <Button label="Pay ₹100" trailingIcon="forward" />
        <Button label="View receipt" icon="receipt" />
        <Button label="Share receipt" icon="share" kind="secondary" />
        <Button label="Continue" disabled />
        <Button label="Processing" loading />
        <Button label="Logout" icon="logout" kind="destructive" />
        <View style={styles.row}>
          <IconButton icon="back" label="Back" />
          <IconButton icon="more" label="More" />
          <IconButton icon="help" label="Help" />
          <TextButton label="See all" trailingIcon="chevronRight" />
          <TextButton label="Manage" tone="link" />
        </View>
        <ChipGroup
          options={[
            { value: 'all', label: 'All' },
            { value: 'paid', label: 'Paid' },
            { value: 'received', label: 'Received' },
            { value: 'pending', label: 'Pending' },
          ]}
          value={tab}
          onChange={setTab}
        />
        <View style={styles.row}>
          <ActionTile icon="scan" label="Scan & pay" primary />
          <ActionTile icon="sendPlane" label="Send" />
          <ActionTile icon="receive" label="Receive" />
          <ActionTile icon="card" label="Cards" />
        </View>
      </Block>

      <Block title="Status">
        <View style={[styles.row, styles.wrap]}>
          <StatusBadge status="completed" label="Paid" />
          <StatusBadge status="received" />
          <StatusBadge status="pending" />
          <StatusBadge status="processing" />
          <StatusBadge status="failed" />
        </View>
        <StatusBadge status="completed" label="Paid ₹100" size="md" />
        <InfoBanner tone="info" icon="info" title="Share this QR code to receive SOL or supported tokens on Solana." />
        <Button label="Show toast" kind="secondary" onPress={() => toast.show('Address copied', 'copy')} />
      </Block>

      <Block title="Money">
        <BalanceCard
          inr={8945}
          usdc={100}
          rate={RATE}
          network="Devnet"
          hidden={false}
          onToggleHidden={() => {}}
          actions={[
            { label: 'Add money', icon: 'add' },
            { label: 'Send', icon: 'send' },
          ]}
        />
        <BalanceCard
          inr={0}
          usdc={0}
          rate={RATE}
          network="Devnet"
          hidden={false}
          loaded={false}
          onToggleHidden={() => {}}
        />
        <AmountInput value={amount} onBackspace={() => setAmount(applyBackspace)} />
        <NumericKeypad onKey={(k) => setAmount((a) => applyKey(a, k))} onBackspace={() => setAmount(applyBackspace)} />
        <QuoteCard usdc={inrToUsdc(Number(amount || 0), RATE)} rate={RATE} onSwap={() => {}} />
        <PayFromRow wallet="Solana wallet" balance={100} onPress={() => {}} />
        <AmountDisplay inr={100} usdc={1.12} rate={RATE} label="Amount paid" />
        <PaymentSummary
          lines={[
            { label: 'Amount (INR)', value: '₹100', emphasis: true },
            { label: 'You pay', value: '1.12 USDC', sub: '1 USDC = ₹89.45', emphasis: true },
            { label: 'Network', value: 'Solana (devnet)', sub: '~0.000005 SOL (≈ ₹0.50)', separated: true },
            { label: 'Transaction ID', value: '7xK...92Lm', copyable: true, copyValue: '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU92Lm' },
          ]}
        />
      </Block>

      <Block title="Payment">
        <MerchantHeader merchant={shopB} eyebrow="Merchant detected" />
        <CategoryStrip category="Groceries" />
        <MerchantCard merchant={shopA} inr={100} usdc={1.12} rate={RATE} />
        <View style={styles.card}>
          <ProgressTimeline
            steps={[
              { title: 'Payment signed', detail: 'Transaction submitted to Solana', state: 'done' },
              { title: 'Confirming on blockchain', detail: 'This usually takes a few seconds', state: 'active' },
              { title: 'Finalizing payment', detail: 'Almost done…', state: 'pending' },
            ]}
          />
        </View>
        <StepStackDemo />
        <ReceiptCard
          merchant={shopB}
          inr={100}
          usdc={1.12}
          date="06 Oct 2026"
          time="2:47 PM"
          lines={[
            { label: 'Transaction ID', value: '7xK...92Lm', copyable: true },
            { label: 'Payment method', value: 'SolUPI wallet' },
            { label: 'Network', value: 'Solana (devnet)' },
            { label: 'UPI ID', value: 'grocery@oksbi', copyable: true },
          ]}
        />
        <QRCodeCard value="solana:7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU" />
        <View style={styles.scanner}>
          <ScannerFrame size={240} />
        </View>
      </Block>

      <Block title="Lists">
        <View style={styles.row}>
          <SearchField value={q} onChangeText={setQ} placeholder="Search by name, UPI ID or amount" />
          <FilterButton active={tab !== 'all'} />
        </View>
        <SectionHeader title="Recent payments" action={{ label: 'See all' }} />
        <TransactionRow title="Example Store" subtitle="shop@okaxis" meta="10:24 AM" amountInr={100} usdc={1.12} initials="ES" onPress={() => {}} />
        <TransactionRow title="Example person" subtitle="person@okaxis" meta="09:12 AM" amountInr={200} direction="credit" status="received" initials="EP" onPress={() => {}} />
        <TransactionRow title="Neighborhood Grocery" subtitle="grocery@oksbi" meta="01:15 PM" amountInr={280} status="completed" statusLabel="Paid" initials="NG" onPress={() => {}} />
        <SectionHeader title="Wallet and security" variant="group" />
        <View style={styles.card}>
          <SettingRow icon="lock" label="Wallet and security" onPress={() => {}} />
          <Divider inset={space.md} />
          <SettingRow icon="bell" label="Notifications" toggle={{ value: notif, onChange: setNotif }} />
          <Divider inset={space.md} />
          <SettingRow icon="palette" label="Theme" value="Light" onPress={() => {}} />
          <Divider inset={space.md} />
          <AccountRow title="Solana wallet" subtitle="100.00 USDC, 0.82 SOL" logo={logos.solana} status="Connected" onPress={() => {}} />
          <Divider inset={space.md} />
          <AccountRow title="UPI Account" subtitle="shop@okaxis" logo={logos.upiArrow} status="Linked" onPress={() => {}} />
        </View>
        <Button label="Logout" icon="logout" kind="destructive" onPress={() => setConfirm(true)} />
        <DetailRow label="Wallet address" value="7xK...92Lm" copyable />
      </Block>

      <Block title="Wallet">
        <WalletCard name="SolUPI Wallet" solName="example.sol" usdc={100} inr={8945} onQrPress={() => {}} />
        <WalletCard name="SolUPI Wallet" solName="example.sol" usdc={0} inr={0} loaded={false} onQrPress={() => {}} />
        <TokenRow symbol="USDC" name="USD Coin" logo={logos.usdc} amount="100.00" inr={8945} onPress={() => {}} />
        <TokenRow symbol="SOL" name="Solana" logo={logos.solana} amount="0.82" inr={11480} onPress={() => {}} />
      </Block>

      <Block title="States">
        <SuccessState title="Paid ₹100" body="You paid ₹100 to Example Store" />
        <ErrorState title="Invalid UPI QR" body="We couldn't read this QR. Try again." primary={{ label: 'Scan again', icon: 'scan' }} />
        <EmptyState title="No payments yet" body="Your completed payments will appear here." icon="receipt" primary={{ label: 'Scan & pay', icon: 'scan' }} />
        <LoadingSkeleton />
      </Block>

      <Block title="Navigation">
        <Text variant="caption" tone="secondary">Rendered inline here; pinned to the bottom in the app.</Text>
      </Block>
      <View style={styles.bleed}>
        <BottomNavigation active={nav} onSelect={setNav} />
      </View>

      <ConfirmationSheet
        visible={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => toast.show('Logged out', 'logout')}
        title="Log out of SolUPI?"
        body="You'll need to verify your phone number to sign back in."
        confirmLabel="Logout"
        destructive
        icon="logout"
      />
    </Screen>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.block}>
      <Text variant="section">{title}</Text>
      <View style={styles.blockBody}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { marginTop: space.xxl, gap: space.sm },
  blockBody: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  wrap: { flexWrap: 'wrap' },
  card: { backgroundColor: colors.card, borderRadius: radius.card, borderWidth: 1, borderColor: colors.hairline, paddingHorizontal: space.md, paddingVertical: space.xs },
  scanner: { alignItems: 'center', backgroundColor: colors.scanner.backdrop, padding: space.xl, borderRadius: radius.card, borderWidth: 1, borderColor: colors.hairline },
  bleed: { marginHorizontal: -space.lg, marginTop: space.md },
});
