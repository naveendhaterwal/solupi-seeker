import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SlidingPill } from '../motion/SlidingPill';
import { colors, layout, radius, space, type IconName } from '@/theme';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';

type ChipProps = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  /** outline: small filter dropdown chips ("Last 30 days ▾") */
  variant?: 'fill' | 'outline';
  trailingIcon?: IconName;
  compact?: boolean;
  /** Inside a SlidingChipGroup: no own background, the group draws it. */
  bare?: boolean;
};

export function Chip({ label, selected, onPress, icon, variant = 'fill', trailingIcon, compact, bare }: ChipProps) {
  const fg = selected ? colors.action.primary : colors.text.primary;
  return (
    <Touchable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={label}
      style={[
        styles.base,
        compact && styles.compact,
        variant === 'outline' && styles.outlineSize,
        !bare && [styles.surface, selected ? styles.selected : styles.unselected],
      ]}
    >
      {icon && <Icon name={icon} size="sm" color={fg} />}
      <Text variant={variant === 'outline' ? 'captionMedium' : 'bodyMedium'} color={fg} numberOfLines={1} style={compact && styles.compactText}>
        {label}
      </Text>
      {trailingIcon && <Icon name={trailingIcon} size="sm" color={fg} />}
    </Touchable>
  );
}

type GroupProps<T extends string> = {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  /** Equal-width segmented control with a sliding pill (tabs, quick amounts). */
  equal?: boolean;
};

/** Row of chips: tabs, filters, quick amounts. Equal mode slides one pill between options. */
export function ChipGroup<T extends string>({ options, value, onChange, equal }: GroupProps<T>) {
  if (equal) return <SlidingChipGroup options={options} value={value} onChange={onChange} />;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scroll} accessibilityRole="tablist">
      {options.map((o) => (
        <Chip key={o.value} label={o.label} selected={o.value === value} onPress={() => onChange(o.value)} />
      ))}
    </ScrollView>
  );
}

/**
 * Layers: slot backgrounds → indicator pill (slides, 250ms) → bare chips (labels).
 * When the value isn't one of the options (e.g. a typed amount) the pill hides.
 */
function SlidingChipGroup<T extends string>({ options, value, onChange }: Omit<GroupProps<T>, 'equal'>) {
  const [width, setWidth] = useState(0);
  const gap = space.xs;
  const n = options.length;
  const slot = width > 0 ? (width - gap * (n - 1)) / n : 0;
  const index = options.findIndex((o) => o.value === value);

  return (
    <View style={styles.row} accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={[StyleSheet.absoluteFill, styles.row, styles.passThrough]}>
        {options.map((o) => (
          <View key={o.value} style={[styles.equal, styles.slotBg]} />
        ))}
      </View>
      {index >= 0 && <SlidingPill index={index} slotWidth={slot} gap={gap} style={styles.pill} />}
      {options.map((o) => (
        <View key={o.value} style={styles.equal}>
          <Chip bare compact label={o.label} selected={o.value === value} onPress={() => onChange(o.value)} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: layout.buttonHeightSm,
    paddingHorizontal: space.lg,
    borderRadius: radius.chip,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
  surface: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderRadius: radius.chip,
  },
  unselected: {
    borderColor: colors.hairline,
  },
  selected: {
    borderColor: colors.action.primary,
  },
  outlineSize: {
    minHeight: layout.chipHeightSm,
    paddingHorizontal: space.sm,
  },
  compact: { paddingHorizontal: space.xxs },
  compactText: { fontSize: 14 },
  scroll: { gap: space.xs },
  row: { flexDirection: 'row', gap: space.xs },
  equal: { flex: 1 },
  passThrough: { pointerEvents: 'none' },
  slotBg: {
    borderRadius: radius.chip,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  pill: {
    borderRadius: radius.chip,
    borderWidth: 1.5,
    borderColor: colors.action.primary,
    backgroundColor: 'transparent',
  },
});
