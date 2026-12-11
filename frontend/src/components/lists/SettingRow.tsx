import type { ReactNode } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { colors, layout, space, type IconName } from '@/theme';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';

type Props = {
  label: string;
  icon?: IconName;
  /** Right-aligned value ("Light", "English", the app version). */
  value?: string;
  /** Leading visual other than an icon (avatar, token logo). */
  leading?: ReactNode;
  sublabel?: string;
  /** Right-aligned element before the chevron. */
  accessory?: ReactNode;
  /** Element under the labels (e.g. a Connected pill) keeps status next to what it describes. */
  below?: ReactNode;
  toggle?: { value: boolean; onChange: (v: boolean) => void };
  onPress?: () => void;
  destructive?: boolean;
  chevron?: boolean;
};

/** Settings, profile and wallet-management rows. */
export function SettingRow({ label, icon, value, leading, sublabel, accessory, below, toggle, onPress, destructive, chevron = !!onPress && !toggle }: Props) {
  const fg = destructive ? colors.text.danger : colors.text.primary;
  const body = (
    <>
      {leading ?? (icon ? <Icon name={icon} color={fg} /> : null)}
      <View style={styles.main}>
        <Text variant="bodyMedium" color={fg} numberOfLines={2}>{label}</Text>
        {sublabel ? <Text variant="caption" tone="secondary" numberOfLines={2}>{sublabel}</Text> : null}
        {below}
      </View>
      {accessory}
      {value ? <Text variant="body" tone="secondary" numberOfLines={1}>{value}</Text> : null}
      {toggle && (
        <Switch
          value={toggle.value}
          onValueChange={toggle.onChange}
          trackColor={{ true: colors.action.primary, false: colors.hairline }}
          thumbColor={colors.text.primary}
          accessibilityLabel={label}
        />
      )}
      {chevron && <Icon name="chevronRight" color={destructive ? fg : colors.text.secondary} />}
    </>
  );
  if (onPress && !toggle) {
    return (
      <Touchable onPress={onPress} feedback="highlight" accessibilityLabel={value ? `${label}, ${value}` : label} style={styles.row}>
        {body}
      </Touchable>
    );
  }
  return <View style={styles.row}>{body}</View>;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: layout.rowMinHeight,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  main: { flex: 1, gap: 2 },
});
