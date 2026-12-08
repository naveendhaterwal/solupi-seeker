import { StyleSheet, View } from 'react-native';
import { Image, type ImageSource } from 'expo-image';
import { colors, layout, radius, space } from '@/theme';
import { Text } from '../primitives/Text';
import { SettingRow } from '../lists/SettingRow';

type Props = {
  title: string;
  subtitle: string;
  logo: ImageSource | number;
  /** Shows a "Connected" / "Linked" pill. */
  status?: string;
  onPress?: () => void;
};

/** Linked accounts: Solana wallet, UPI account. */
export function AccountRow({ title, subtitle, logo, status, onPress }: Props) {
  return (
    <SettingRow
      label={title}
      sublabel={subtitle}
      onPress={onPress}
      leading={<Image source={logo} style={styles.logo} accessible={false} />}
      below={
        status ? (
          <View style={styles.pill}>
            <Text variant="micro" color={colors.status.success.fg}>{status}</Text>
          </View>
        ) : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  logo: { width: layout.avatar + 4, height: layout.avatar + 4 },
  pill: { alignSelf: 'flex-start', marginTop: space.xxs, paddingHorizontal: space.sm, paddingVertical: space.xxs, borderRadius: radius.pill, backgroundColor: colors.status.success.bg },
});
