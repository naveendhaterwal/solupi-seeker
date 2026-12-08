import { StyleSheet, View } from 'react-native';
import { Button, Text } from '@/components';
import { colors, space } from '@/theme';
import { BottomSheet } from './BottomSheet';

type Props = {
  visible: boolean;
  onClose: () => void;
};

export function AboutSheet({ visible, onClose }: Props) {
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.content}>
        <View style={styles.header}>
          <Text variant="title">About SolUPI</Text>
          <Text variant="body" color={colors.text.secondary}>
            Version 1.0.0, Solana devnet
          </Text>
          <Text variant="body" color={colors.text.secondary} style={styles.body}>
            Icons: Uicons by Flaticon. Typeface: General Sans by Indian Type Foundry.
          </Text>
        </View>
        <Button label="Close" kind="secondary" onPress={onClose} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg, paddingBottom: space.xs },
  header: { gap: space.xs },
  body: { marginTop: space.sm },
});
