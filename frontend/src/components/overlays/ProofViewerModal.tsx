import { Modal, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, space } from '@/theme';
import { Icon } from '../primitives/Icon';
import { Touchable } from '../primitives/Touchable';

type Props = {
  visible: boolean;
  imageUrl: string;
  onClose: () => void;
};

/**
 * Full-screen payment proof image viewer matching G14:
 * Modal, black background (colors.bg), close button, pinch not required.
 */
export function ProofViewerModal({ visible, imageUrl, onClose }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent={false}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <View style={[styles.header, { paddingTop: insets.top + space.sm }]}>
          <Touchable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close payment proof viewer"
            style={styles.closeButton}
          >
            <Icon name="close" size={24} color={colors.text.primary} />
          </Touchable>
        </View>
        <View style={styles.imageContainer}>
          <Image
            source={{ uri: imageUrl }}
            style={styles.fullImage}
            contentFit="contain"
            accessibilityLabel="Payment proof screenshot"
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    zIndex: 10,
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageContainer: {
    flex: 1,
    paddingHorizontal: space.md,
    paddingBottom: space.xl,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullImage: {
    width: '100%',
    height: '100%',
  },
});
