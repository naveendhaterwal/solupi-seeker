import { StyleSheet, View } from 'react-native';
import type { Payment } from '@/api/payments';
import { shortAddress } from '@/lib/format';
import { colors, radius, space } from '@/theme';
import { Button } from '../buttons/Button';
import { StatusBadge, type PaymentStatus as BadgeStatus } from '../feedback/StatusBadge';
import { DetailRow } from '../lists/DetailRow';
import { Card, Divider } from '../primitives/Card';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';

type Props = {
  payment: Payment;
  /** Simulated UPI approval; only offered by a DEMO_MODE backend. */
  onSimulateApproval?: () => void;
  simulating?: boolean;
};

function Row({ label, status, word }: { label: string; status: BadgeStatus; word: string }) {
  return (
    <View style={styles.row}>
      <Text tone="secondary">{label}</Text>
      <StatusBadge status={status} label={word} />
    </View>
  );
}

/**
 * Developer/demo view of the backend record. Shown only in DEMO mode or dev
 * builds, never in the production flow. Everything simulated says DEMO.
 */
export function DemoPanel({ payment: p, onSimulateApproval, simulating }: Props) {
  const solana: [BadgeStatus, string] =
    p.solanaStatus === 'CONFIRMED' ? ['completed', 'Confirmed'] : p.solanaStatus === 'FAILED' ? ['failed', 'Failed'] : p.solanaStatus === 'PENDING' ? ['processing', 'Confirming'] : ['pending', 'Not sent'];
  const message: [BadgeStatus, string] =
    p.messageStatus === 'SENT' ? ['completed', 'Sent via Telegram'] : p.messageStatus === 'SIMULATED' ? ['processing', 'Telegram Bot'] : p.messageStatus === 'FAILED' ? ['failed', 'Failed'] : ['pending', 'Not sent'];
  const upi: [BadgeStatus, string] =
    p.upiStatus === 'CONFIRMED'
      ? ['completed', p.upiConfirmationSource === 'demo' ? 'Simulated (demo)' : 'Confirmed']
      : p.upiStatus === 'PENDING'
        ? ['processing', 'Waiting for approval']
        : p.upiStatus === 'EXPIRED' || p.upiStatus === 'FAILED'
          ? ['failed', p.upiStatus === 'EXPIRED' ? 'Expired' : 'Failed']
          : p.upiStatus === 'LINK_CREATED'
            ? ['completed', 'Link generated']
            : ['pending', 'No link yet'];

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <Text variant="bodyMedium">Payment {p.paymentId}</Text>
        <View style={styles.tag}>
          <Icon name="info" size="sm" color={colors.status.warning.fg} />
          <Text variant="captionMedium" color={colors.status.warning.fg}>DEMO</Text>
        </View>
      </View>
      <Row label="Solana" status={solana[0]} word={solana[1]} />
      <Row label="Telegram" status={message[0]} word={message[1]} />
      <Row label="UPI" status={upi[0]} word={upi[1]} />
      {p.solanaSignature && <DetailRow label="Solana tx" value={shortAddress(p.solanaSignature)} copyable copyValue={p.solanaSignature} />}
      {p.upiReference && <DetailRow label="UPI Tx ID" value={p.upiReference} copyable copyValue={p.upiReference} />}
      {onSimulateApproval && (
        <>
          <Divider />
          <Text variant="caption" tone="secondary">Simulates the payer approving in their UPI app. Not a bank confirmation.</Text>
          <Button label="Simulate payer approval (DEMO)" kind="secondary" size="md" loading={simulating} disabled={simulating} onPress={onSimulateApproval} />
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  tag: { flexDirection: 'row', alignItems: 'center', gap: space.xxs, paddingHorizontal: space.sm, paddingVertical: space.xxs, borderRadius: radius.pill, backgroundColor: colors.status.warning.bg },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
