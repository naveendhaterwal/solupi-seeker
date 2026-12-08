import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { AppHeader, RowGroup, Screen, SettingRow, Text, useToast } from '@/components';
import { useAppState } from '@/state/AppState';
import { space } from '@/theme';

/** Demo controls: open every state screen and flip the data that drives empty states. */
export default function StatesGallery() {
  const { transactions, usdc, sol, dispatch } = useAppState();
  const toast = useToast();
  const historyEmpty = transactions.length === 0;
  const walletEmpty = usdc === 0 && sol === 0;

  return (
    <Screen header={<AppHeader title="States" />}>
      <View style={styles.body}>
        <Text tone="secondary">Every error, pending and empty state, for demos and design review.</Text>

        <RowGroup title="Error and pending">
          <SettingRow icon="scanQr" label="Invalid UPI QR" onPress={() => router.push({ pathname: '/state/[kind]', params: { kind: 'invalid-qr' } })} />
          <SettingRow icon="wallet" label="Not enough USDC" onPress={() => router.push({ pathname: '/state/[kind]', params: { kind: 'insufficient' } })} />
          <SettingRow icon="alert" label="Payment failed" onPress={() => router.push({ pathname: '/state/[kind]', params: { kind: 'failed' } })} />
          <SettingRow icon="offline" label="Connection interrupted" onPress={() => router.push({ pathname: '/state/[kind]', params: { kind: 'network' } })} />
          <SettingRow icon="pending" label="Payment pending" onPress={() => router.push({ pathname: '/state/[kind]', params: { kind: 'pending' } })} />
        </RowGroup>

        <RowGroup title="Empty states">
          <SettingRow
            icon="receipt"
            label="Empty activity"
            sublabel="Clears payment history"
            toggle={{ value: historyEmpty, onChange: (v) => dispatch({ type: v ? 'clearHistory' : 'restoreHistory' }) }}
          />
          <SettingRow
            icon="wallet"
            label="Empty wallet"
            sublabel="Sets USDC and SOL to zero"
            toggle={{ value: walletEmpty, onChange: (v) => dispatch({ type: v ? 'emptyWallet' : 'restoreWallet' }) }}
          />
        </RowGroup>

        <RowGroup title="Flow">
          <SettingRow
            icon="refresh"
            label="Replay splash and onboarding"
            onPress={() => {
              dispatch({ type: 'resetOnboarding' });
              router.dismissAll();
              router.replace('/');
            }}
          />
          <SettingRow icon="palette" label="Design system" onPress={() => router.push('/dev/system')} />
          <SettingRow icon="book" label="Component gallery" onPress={() => router.push('/dev/components')} />
          <SettingRow icon="alert" label="Break UI (worst-case data)" onPress={() => router.push('/dev/worst' as any)} />
          <SettingRow icon="check" label="Show a toast" onPress={() => toast.show('Address copied', 'copy')} />
        </RowGroup>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.lg, paddingTop: space.xs },
});
