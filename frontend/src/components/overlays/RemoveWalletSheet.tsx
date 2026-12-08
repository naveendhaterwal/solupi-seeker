import { StyleSheet, View } from 'react-native';
import { Button, Text } from '@/components';
import { colors, space } from '@/theme';
import { BottomSheet } from './BottomSheet';

type Props = {
  visible: boolean;
  onClose: () => void;
  onRemove: () => void;
  /** Connected over Mobile Wallet Adapter: disconnect, the key stays in the wallet app. */
  external?: boolean;
};

export function RemoveWalletSheet({ visible, onClose, onRemove, external = false }: Props) {
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.content}>
        <View style={styles.header}>
          <Text variant="title">{external ? 'Disconnect your wallet?' : 'Remove wallet from this phone?'}</Text>
          <Text variant="body" color={colors.text.secondary}>
            {external
              ? 'SolUPI forgets this wallet on this phone. Your key and funds stay in your wallet app.'
              : 'The test wallet key is deleted from this phone. Any test USDC in it can no longer be used here.'}
          </Text>
        </View>
        <View style={styles.actions}>
          <Button
            label={external ? 'Disconnect' : 'Remove'}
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
