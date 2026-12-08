import { StyleSheet, View } from 'react-native';
import { Button, Text } from '@/components';
import { colors, space } from '@/theme';
import { BottomSheet } from './BottomSheet';

type Props = {
  visible: boolean;
  onClose: () => void;
  onRemove: () => void;
};

export function RemoveWalletSheet({ visible, onClose, onRemove }: Props) {
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.content}>
        <View style={styles.header}>
          <Text variant="title">Remove wallet from this phone?</Text>
          <Text variant="body" color={colors.text.secondary}>
            The test wallet key is deleted from this phone. Any test USDC in it can no longer be used here.
          </Text>
        </View>
        <View style={styles.actions}>
          <Button
            label="Remove"
            kind="destructive"
            onPress={() => {
              onClose();
              onRemove();
            }}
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
  actions: { gap: space.sm },
});
