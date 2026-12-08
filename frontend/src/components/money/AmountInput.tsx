import { StyleSheet, View } from 'react-native';
import { colors, iconSize, layout, radius, space, type } from '@/theme';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';

type Props = {
  /** Raw digits the user typed, e.g. "1000" or "12.5". */
  value: string;
  onBackspace: () => void;
  /** Tapping the figure (e.g. to reopen the keypad). */
  onPress?: () => void;
  label?: string;
  align?: 'left' | 'center';
};

/** Big ₹ field in an input panel. Paired with NumericKeypad; never opens the system keyboard. */
export function AmountInput({ value, onBackspace, onPress, label, align = 'left' }: Props) {
  const empty = value === '' || value === '0';
  const shown = empty ? '0' : Number(value.split('.')[0]).toLocaleString('en-IN') + (value.includes('.') ? '.' + value.split('.')[1] : '');
  return (
    <View style={styles.box}>
      <Touchable
        feedback="none"
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole="adjustable"
        accessibilityLabel={`${label ?? 'Amount'}, ₹${shown}`}
        accessibilityHint={onPress ? 'Opens the keypad' : undefined}
        style={[styles.main, align === 'center' && styles.center]}
      >
        {label ? <Text variant="caption" tone="secondary">{label}</Text> : null}
        <View style={styles.figure}>
          <Text variant="amountXL" tone={empty ? 'secondary' : 'primary'} style={styles.rupee}>₹</Text>
          {/* Typed digits change instantly, like Slice's keypad (measured 2026-12-09):
              motion on every keystroke slows reading the amount. */}
          <Text variant="amountXL" tone={empty ? 'secondary' : 'primary'}>{shown}</Text>
        </View>
      </Touchable>
      {!empty && (
        <Touchable onPress={onBackspace} feedback="opacity" accessibilityLabel="Delete last digit" hitSlop={12} style={styles.back}>
          <Icon name="backspace" size={iconSize.lg} color={colors.text.secondary} />
        </Touchable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 104,
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
    borderRadius: radius.card,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  main: { flex: 1, gap: space.xxs },
  center: { alignItems: 'center' },
  figure: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs },
  rupee: { fontSize: type.amountXL.fontSize * 0.9 },
  back: { width: layout.touch, height: layout.touch, alignItems: 'center', justifyContent: 'center' },
});
