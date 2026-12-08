import { StyleSheet, View } from 'react-native';
import { colors, layout, radius, space } from '@/theme';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';
import { BottomSheet } from './BottomSheet';

type Option<T extends string> = { value: T; label: string; detail?: string };

type Props<T extends string> = {
  visible: boolean;
  onClose: () => void;
  title: string;
  options: Option<T>[];
  value: T;
  onChange: (v: T) => void;
};

/** Single-choice settings (Theme, Language, Network): pick one, sheet closes. */
export function OptionSheet<T extends string>({ visible, onClose, title, options, value, onChange }: Props<T>) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title}>
      <View accessibilityRole="radiogroup">
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <Touchable
              key={o.value}
              feedback="highlight"
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={o.detail ? `${o.label}, ${o.detail}` : o.label}
              onPress={() => {
                onChange(o.value);
                onClose();
              }}
              style={styles.row}
            >
              <View style={styles.flex}>
                <Text variant="bodyLMedium">{o.label}</Text>
                {o.detail ? <Text variant="caption" tone="secondary">{o.detail}</Text> : null}
              </View>
              <View style={[styles.radio, selected && styles.radioOn]}>
                {selected && <Icon name="check" size={14} color={colors.selected.onSolid} strokeWidth={3} />}
              </View>
            </Touchable>
          );
        })}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: layout.rowMinHeight, paddingVertical: space.sm, borderRadius: radius.md },
  flex: { flex: 1, gap: 2 },
  radio: { width: 24, height: 24, borderRadius: radius.pill, borderWidth: 2, borderColor: colors.hairline, alignItems: 'center', justifyContent: 'center' },
  radioOn: { backgroundColor: colors.selected.solid, borderColor: colors.selected.solid },
});
