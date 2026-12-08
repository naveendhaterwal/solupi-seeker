import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { colors, fonts, iconSize, space } from '@/theme';
import { Swap } from '../motion/Swap';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';
import { useToast } from '../feedback/Toast';

type Props = {
  label: string;
  value: string;
  /** Second line under the value ("1 USDC = ₹89.45"). */
  sub?: string;
  /** Leading visual on the value side (wallet logo). */
  valueLeading?: ReactNode;
  /** Copies `copyValue ?? value` and confirms with a toast. */
  copyable?: boolean;
  copyValue?: string;
  emphasis?: boolean;
  onPress?: () => void;
};

const COPIED_MS = 1600;

/** Label left, value right: receipts, confirmation breakdowns, wallet details. */
export function DetailRow({ label, value, sub, valueLeading, copyable, copyValue, emphasis, onPress }: Props) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await Clipboard.setStringAsync(copyValue ?? value);
    toast.show(`${label} copied`, 'copy');
    setCopied(true);
    setTimeout(() => setCopied(false), COPIED_MS);
  };
  return (
    <View style={styles.row}>
      <Text variant="body" tone="secondary" style={styles.label}>{label}</Text>
      <View style={styles.valueWrap}>
        {valueLeading}
        <View style={styles.valueText}>
          <Text variant={emphasis ? 'amountM' : 'bodyMedium'} style={styles.val} align="right" numberOfLines={emphasis ? undefined : 1} ellipsizeMode="middle">{value}</Text>
          {sub ? <Text variant="caption" tone="secondary" align="right">{sub}</Text> : null}
        </View>
        {copyable && (
          <Touchable onPress={copy} feedback="opacity" accessibilityLabel={`Copy ${label}`} hitSlop={12}>
            {/* Icon swap: copy → check, then back (transitions.dev #09). */}
            <Swap swapKey={copied} kind="icon">
              <Icon name={copied ? 'check' : 'copy'} size={iconSize.sm + 2} color={copied ? colors.status.success.fg : colors.text.primary} />
            </Swap>
          </Touchable>
        )}
        {onPress && (
          <Touchable onPress={onPress} feedback="opacity" accessibilityLabel={label} hitSlop={12}>
            <Icon name="chevronRight" color={colors.text.secondary} />
          </Touchable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: space.md, paddingVertical: space.xs },
  label: { flexShrink: 0 },
  // minWidth 0: without it a long one-line value won't shrink and pushes the copy icon out of the card.
  valueWrap: { flexDirection: 'row', alignItems: 'center', gap: space.xs, flexShrink: 1, minWidth: 0 },
  valueText: { alignItems: 'flex-end', flexShrink: 1, minWidth: 0 },
  val: { fontFamily: fonts.medium },
});
