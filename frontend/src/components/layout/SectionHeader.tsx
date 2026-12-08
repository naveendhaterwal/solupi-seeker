import { StyleSheet, View } from 'react-native';
import { layout, space } from '@/theme';
import { TextButton } from '../buttons/TextButton';
import { Text } from '../primitives/Text';

type Props = {
  title: string;
  action?: { label: string; onPress?: () => void };
  /** group: small grey date/group label ("Today", "Account & Security") */
  variant?: 'section' | 'group';
};

export function SectionHeader({ title, action, variant = 'section' }: Props) {
  return (
    <View style={[styles.row, variant === 'group' && styles.group]}>
      <Text variant={variant === 'section' ? 'section' : 'bodyMedium'} tone={variant === 'section' ? 'primary' : 'secondary'} accessibilityRole="header">
        {title}
      </Text>
      {action && <TextButton label={action.label} onPress={action.onPress} trailingIcon="chevronRight" />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: layout.touch },
  group: { minHeight: 0, paddingTop: space.md, paddingBottom: space.xs },
});
