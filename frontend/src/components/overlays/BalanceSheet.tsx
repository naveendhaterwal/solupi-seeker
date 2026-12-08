import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, DetailRow, Text, useToast } from '@/components';
import { colors, radius, space } from '@/theme';
import { formatINR, floorTokenAmount } from '@/lib/format';
import { useAppState } from '@/state/AppState';
import { BottomSheet } from './BottomSheet';

type Props = {
  visible: boolean;
  onClose: () => void;
};

export function BalanceSheet({ visible, onClose }: Props) {
  const { usdc, sol, rate, prefs, dispatch } = useAppState();
  const toast = useToast();

  // No made-up fallback rate: without a live rate, show the USDC amount alone.
  const usdcFormatted = rate > 0 ? `${floorTokenAmount(usdc, 2)} (≈ ${formatINR(Math.round(usdc * rate))})` : floorTokenAmount(usdc, 2);
  const solFormatted = floorTokenAmount(sol, 4);

  const toggleHide = () => {
    const next = !prefs.hideBalance;
    dispatch({ type: 'setPref', patch: { hideBalance: next } });
    toast.show('Balances hidden');
    onClose();
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.content}>
        <View style={styles.header}>
          <Text variant="title">Your balance</Text>
          <Text variant="body" color={colors.text.secondary}>
            USDC pays for UPI. A little SOL pays the Solana network fee.
          </Text>
        </View>

        <Card style={styles.card}>
          <DetailRow label="USDC" value={usdcFormatted} />
          <DetailRow label="SOL for fees" value={solFormatted} />
        </Card>

        <View style={styles.actions}>
          <Button
            label="Add USDC"
            onPress={() => {
              onClose();
              router.push('/wallet/receive');
            }}
          />
          <Button
            label={prefs.hideBalance ? 'Show balances' : 'Hide balances'}
            kind="secondary"
            onPress={toggleHide}
          />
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
