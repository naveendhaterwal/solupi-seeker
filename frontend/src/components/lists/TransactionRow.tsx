import { StyleSheet, View } from 'react-native';
import type { ImageSource } from 'expo-image';
import { colors, fonts, space, type IconName } from '@/theme';
import { formatActivityDate } from '@/lib/dates';
import { formatINR } from '@/lib/format';
import { resolvePartyVisual, type PartyVisual } from '@/lib/brands';
import { Avatar } from '../primitives/Avatar';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';
import type { PaymentStatus } from '../feedback/StatusBadge';

type Props = {
  title: string;
  /** Display date like "30 Oct '26" or VPA */
  subtitle: string;
  /** Optional extra metadata or time */
  meta?: string;
  /** ISO timestamp if available */
  at?: string;
  amountInr: number;
  direction?: 'debit' | 'credit';
  usdc?: number;
  status?: PaymentStatus;
  statusLabel?: string;
  partyUpi?: string;
  visual?: PartyVisual;
  logo?: ImageSource | number;
  initials?: string;
  icon?: IconName;
  onPress?: () => void;
};

/**
 * Quiet Transaction Row (Slice style, 2026-10-30 Figma design).
 *
 * - Paid: name, date ("30 Oct '26"), white amount with no minus and no .00, no label.
 * - Pending: yellow clock + "Pending".
 * - Failed: red ✕ + "Failed".
 * - Refunded / Received: green amount + the word.
 * - Row 80pt, no dividers.
 * - accessibilityLabel states the status.
 */
export function TransactionRow({
  title,
  subtitle,
  at,
  amountInr,
  direction = 'debit',
  status = 'completed',
  partyUpi,
  visual: propVisual,
  logo,
  initials,
  icon,
  onPress,
}: Props) {
  const displayDate = at ? formatActivityDate(at) : subtitle;
  const resolvedVisual = propVisual ?? (partyUpi ? resolvePartyVisual(partyUpi, title) : undefined);
  const formattedAmount = formatINR(amountInr);

  const isRefunded = status === 'refunded';
  const isReceived = direction === 'credit' && (status === 'completed' || status === 'received');
  const isPending = status === 'pending' || status === 'processing';
  const isFailed = status === 'failed';
  const isRefundDue = status === 'refund_due';

  // Amount color: green for refunded or received; white for paid/pending/failed
  const isGreenAmount = isRefunded || isReceived;
  const amountColor = isGreenAmount ? colors.status.success.fg : colors.text.primary;

  // Accessibility status statement
  const statusWord = isRefunded
    ? 'refunded'
    : isReceived
      ? 'received'
      : isPending
        ? 'pending'
        : isFailed
          ? 'failed'
          : isRefundDue
            ? 'not paid to the shop, refund due'
            : 'paid';
  const a11y = `${title}, ${statusWord} ${formattedAmount}, ${displayDate}`;

  return (
    <Touchable
      onPress={onPress}
      feedback="highlight"
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={styles.row}
    >
      <Avatar
        size={48}
        source={logo}
        initials={initials ?? resolvedVisual?.initials}
        visual={resolvedVisual}
        icon={icon}
      />

      <View style={styles.main}>
        <Text variant="bodyLMedium" color={colors.text.primary} numberOfLines={1} style={styles.titleText}>
          {title}
        </Text>
        <Text variant="caption" color={colors.text.secondary} numberOfLines={1}>
          {displayDate}
        </Text>
      </View>

      <View style={styles.end}>
        <Text
          variant="amountM"
          color={amountColor}
          numberOfLines={1}
          style={styles.amountText}
        >
          {formattedAmount}
        </Text>

        {isPending ? (
          <View style={styles.statusRow}>
            <Icon name="clock" size={12} color={colors.status.warning.fg} />
            <Text variant="caption" color={colors.status.warning.fg} style={styles.statusText}>
              Pending
            </Text>
          </View>
        ) : isRefundDue ? (
          <View style={styles.statusRow}>
            <Icon name="clock" size={12} color={colors.status.warning.fg} />
            <Text variant="caption" color={colors.status.warning.fg} style={styles.statusText}>
              Refund due
            </Text>
          </View>
        ) : isFailed ? (
          <View style={styles.statusRow}>
            <Icon name="close" size={12} color={colors.status.error.fg} />
            <Text variant="caption" color={colors.status.error.fg} style={styles.statusText}>
              Failed
            </Text>
          </View>
        ) : isRefunded ? (
          <Text variant="caption" color={colors.text.secondary}>
            Refunded
          </Text>
        ) : isReceived ? (
          <Text variant="caption" color={colors.text.secondary}>
            Received
          </Text>
        ) : null}
      </View>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  row: {
    height: 80,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.xl,
  },
  main: {
    flex: 1,
    gap: 2,
    justifyContent: 'center',
  },
  titleText: {
    fontFamily: fonts.medium,
  },
  end: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 2,
    flexShrink: 0,
  },
  amountText: {
    fontFamily: fonts.medium,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statusText: {
    fontFamily: fonts.regular,
  },
});
