import { StyleSheet, View } from 'react-native';
import { Button, Text } from '@/components';
import { colors, space } from '@/theme';
import { BottomSheet } from './BottomSheet';

type Props = {
  visible: boolean;
  onClose: () => void;
  rate: number;
};

export function RateInfoSheet({ visible, onClose, rate }: Props) {
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.content}>
        <View style={styles.header}>
          <Text variant="title">{`₹${rate.toFixed(2)} per USDC`}</Text>
          <Text variant="body" color={colors.text.secondary}>
            Live USD to INR rate, refreshed every 60 seconds. When you tap Pay, your price is held for 10 minutes.
          </Text>
        </View>
        <Button label="Got it" kind="secondary" onPress={onClose} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg, paddingBottom: space.xs },
  header: { gap: space.xs },
});
