import { StyleSheet, View } from 'react-native';
import { Button, Text } from '@/components';
import { colors, space } from '@/theme';
import { BottomSheet } from './BottomSheet';

type Props = {
  visible: boolean;
  onClose: () => void;
  onLogOut: () => void;
};

export function LogOutSheet({ visible, onClose, onLogOut }: Props) {
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.content}>
        <View style={styles.header}>
          <Text variant="title">Log out of SolUPI?</Text>
          <Text variant="body" color={colors.text.secondary}>
            Your wallet stays on Solana. Sign in again with Google to get back to it.
          </Text>
        </View>
        <View style={styles.actions}>
          <Button
            label="Log out"
            kind="destructive"
            onPress={() => {
              onClose();
              onLogOut();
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
