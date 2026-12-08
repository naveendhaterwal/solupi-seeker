import { StyleSheet, View } from 'react-native';
import { Button, Text } from '@/components';
import { colors, space } from '@/theme';
import { BottomSheet } from './BottomSheet';

type Props = {
  visible: boolean;
  onClose: () => void;
  onCancelPayment: () => void;
  /** Token symbol shown in the copy: USDC, SOL, or a test token like BONK. */
  token?: string;
};

export function CancelPaymentSheet({ visible, onClose, onCancelPayment, token = 'USDC' }: Props) {
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.content}>
        <View style={styles.header}>
          <Text variant="title">Cancel this payment?</Text>
          <Text variant="body" color={colors.text.secondary}>
            {`No ${token} has left your wallet yet.`}
          </Text>
        </View>
        <View style={styles.actions}>
          <Button
            label="Cancel payment"
            kind="destructive"
            onPress={() => {
              onClose();
              onCancelPayment();
            }}
          />
          <Button label="Keep paying" kind="secondary" onPress={onClose} />
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg, paddingBottom: space.xs },
  header: { gap: space.xs },
  actions: { gap: space.sm },
});
