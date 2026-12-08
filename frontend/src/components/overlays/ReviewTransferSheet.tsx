import { StyleSheet, View } from 'react-native';
import { Button, Card, DetailRow, Divider, Text } from '@/components';
import { colors, radius, space } from '@/theme';
import { BottomSheet } from './BottomSheet';

type Props = {
  visible: boolean;
  onClose: () => void;
  onConfirm: () => void;
  amount: string;
  token: string;
  recipient: string;
  networkFee?: string;
  loading?: boolean;
};

export function ReviewTransferSheet({
  visible,
  onClose,
  onConfirm,
  amount,
  token,
  recipient,
  networkFee = '~0.000005 SOL',
  loading,
}: Props) {
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.content}>
        <View style={styles.header}>
          <Text variant="title">Review transfer</Text>
        </View>

        <Card style={styles.card}>
          <DetailRow label="Send" value={`${amount} ${token}`} />
          <Divider />
          <DetailRow label="To" value={recipient} />
          <Divider />
          <DetailRow label="Network fee" value={networkFee} />
        </Card>

        <View style={styles.actions}>
          <Button
            label={`Confirm and send ${amount} ${token}`}
            loading={loading}
            onPress={onConfirm}
          />
          <Button label="Cancel" kind="secondary" onPress={onClose} />
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg, paddingBottom: space.xs },
  header: { gap: space.xs },
  card: { paddingVertical: space.xxs, backgroundColor: colors.card, borderRadius: radius.card },
  actions: { gap: space.sm },
});
