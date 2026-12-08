import { StyleSheet, View } from 'react-native';
import { colors, radius, space, type IconName } from '@/theme';
import { Button } from '../buttons/Button';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { BottomSheet } from './BottomSheet';

type Props = {
  visible: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  body: string;
  confirmLabel: string;
  /** Secondary button; rename when "Cancel" would be ambiguous (e.g. cancelling a payment). */
  cancelLabel?: string;
  destructive?: boolean;
  icon?: IconName;
};

/** "Are you sure?" for destructive or irreversible actions (logout, delete wallet). */
export function ConfirmationSheet({ visible, onClose, onConfirm, title, body, confirmLabel, cancelLabel = 'Cancel', destructive, icon = 'alert' }: Props) {
  const tone = destructive ? colors.status.error : colors.status.neutral;
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.body}>
        <View style={[styles.disc, { backgroundColor: tone.bg }]}>
          <Icon name={icon} size="lg" color={tone.fg} />
        </View>
        <Text variant="section" align="center" accessibilityRole="header">{title}</Text>
        <Text tone="secondary" align="center">{body}</Text>
      </View>
      <View style={styles.actions}>
        <Button
          label={confirmLabel}
          kind={destructive ? 'destructive' : 'primary'}
          onPress={() => {
            onClose();
            onConfirm();
          }}
        />
        <Button label={cancelLabel} kind="secondary" onPress={onClose} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { alignItems: 'center', gap: space.xs, paddingVertical: space.sm },
  disc: { width: 56, height: 56, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', marginBottom: space.xs },
  actions: { gap: space.sm },
});
