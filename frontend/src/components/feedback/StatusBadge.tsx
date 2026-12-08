import { StyleSheet, View } from 'react-native';
import { colors, radius, space, type IconName, type StatusTone } from '@/theme';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';

/** refund_due: the crypto reached SolUPI but the shop was never paid, so SolUPI owes it back. */
export type PaymentStatus = 'completed' | 'received' | 'refunded' | 'refund_due' | 'pending' | 'processing' | 'failed';

const STATUS: Record<PaymentStatus, { tone: StatusTone; icon: IconName; label: string }> = {
  completed: { tone: 'success', icon: 'checkCircle', label: 'Completed' },
  received: { tone: 'success', icon: 'receive', label: 'Received' },
  refunded: { tone: 'success', icon: 'receive', label: 'Refunded' },
  refund_due: { tone: 'warning', icon: 'clock', label: 'Refund due' },
  pending: { tone: 'warning', icon: 'clock', label: 'Pending' },
  processing: { tone: 'warning', icon: 'pending', label: 'Processing' },
  failed: { tone: 'error', icon: 'alert', label: 'Failed' },
};

type Props = {
  status: PaymentStatus;
  /** Override the default word (e.g. "Paid", "Payment successful"). */
  label?: string;
  size?: 'sm' | 'md';
};

/** Icon + word, never colour alone. */
export function StatusBadge({ status, label, size = 'sm' }: Props) {
  const s = STATUS[status];
  const { fg, bg } = colors.status[s.tone];
  const md = size === 'md';
  return (
    <View style={[styles.base, { backgroundColor: bg }, md && styles.md]} accessibilityRole="text" accessibilityLabel={label ?? s.label}>
      <Icon name={s.icon} size={md ? 'md' : 12} color={fg} strokeWidth={md ? 2 : 2.2} />
      <Text variant={md ? 'bodyMedium' : 'micro'} color={fg}>
        {label ?? s.label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xxs,
    paddingHorizontal: space.xs,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  md: { gap: space.xs, paddingHorizontal: space.md, paddingVertical: space.xs, alignSelf: 'center' },
});
