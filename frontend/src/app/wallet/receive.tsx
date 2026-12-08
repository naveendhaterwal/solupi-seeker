import { useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import {
  AppHeader,
  Button,
  Card,
  ChipGroup,
  Icon,
  InfoBanner,
  QRCodeCard,
  Screen,
  SectionHeader,
  Text,
  Touchable,
  useToast,
} from '@/components';
import { NETWORK } from '@/data/mock';
import { useAppState } from '@/state/AppState';
import { shortAddress } from '@/lib/format';
import { colors, logos, space } from '@/theme';

/** Circle devnet USDC, used until the backend's configured mint has loaded. */
const DEFAULT_USDC_MINT = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU';

const ASSETS = [
  { value: 'USDC', label: 'USDC' },
  { value: 'SOL', label: 'SOL' },
] as const;

export default function ReceiveScreen() {
  const toast = useToast();
  const { wallet, balance } = useAppState();
  const address = wallet.address ?? '';
  const [asset, setAsset] = useState<'USDC' | 'SOL'>('USDC');
  const mint = balance.config?.usdcMint ?? DEFAULT_USDC_MINT;
  const qrValue = asset === 'USDC' ? `solana:${address}?spl-token=${mint}` : `solana:${address}`;

  const copy = async (value: string, what: string) => {
    await Clipboard.setStringAsync(value);
    toast.show(`${what} copied`, 'copy');
  };
  const share = () => Share.share({ message: `Send ${asset} on Solana (${NETWORK}) to\n${address}` }).catch(() => {});

  return (
    <Screen
      header={<AppHeader title={`Receive ${asset}`} />}
      footer={
        <View style={styles.footer}>
          <Button label="Share" icon="share" kind="secondary" onPress={share} style={styles.flex} />
          <Button label="Copy" icon="copy" accessibilityLabel="Copy wallet address" onPress={() => copy(address, 'Wallet address')} style={styles.flex} />
        </View>
      }
    >
      <View style={styles.body}>
        <ChipGroup equal options={ASSETS} value={asset} onChange={setAsset} />

        <Card style={styles.qrCard}>
          <QRCodeCard value={qrValue} size={216} />
          <Text variant="section">Your Solana wallet</Text>
          <Touchable feedback="opacity" onPress={() => copy(address, 'Wallet address')} accessibilityLabel={`Address ${shortAddress(address)}, copy`} style={styles.nameRow}>
            <Text tone="secondary">{shortAddress(address)}</Text>
            <Icon name="copy" size="sm" color={colors.text.secondary} />
          </Touchable>
        </Card>

        <InfoBanner tone="info" icon="info" title={`Only send ${asset} on Solana (${NETWORK}) to this address. Other networks can’t be recovered.`} />

        <View>
          <SectionHeader title="Supported assets" variant="group" />
          <View style={styles.assets}>
            {[
              { logo: logos.usdc, symbol: 'USDC', name: 'USD Coin' },
              { logo: logos.solana, symbol: 'SOL', name: 'Solana' },
            ].map((a) => (
              <View key={a.symbol} style={styles.asset}>
                <Image source={a.logo} style={styles.assetLogo} accessible={false} />
                <View>
                  <Text variant="bodyMedium">{a.symbol}</Text>
                  <Text variant="caption" tone="secondary">{a.name}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.lg, paddingTop: space.xs },
  qrCard: { alignItems: 'center', gap: space.xs, paddingVertical: space.xl },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 32 },
  assets: { flexDirection: 'row', gap: space.xl },
  asset: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  assetLogo: { width: 40, height: 40 },
  footer: { flexDirection: 'row', gap: space.sm },
  flex: { flex: 1 },
});
