import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import {
  AppHeader,
  Button,
  Card,
  ConnectedAppsSheet,
  Icon,
  RemoveWalletSheet,
  Screen,
  Text,
  Touchable,
  WalletRecoverySheet,
  useToast,
} from '@/components';
import { NETWORK } from '@/data/mock';
import { shortAddress } from '@/lib/format';
import { useAppState } from '@/state/AppState';
import { explorerAddressUrl, openExplorer } from '@/lib/explorer';
import { colors, radius, space } from '@/theme';

type Sheet = null | 'recovery' | 'apps' | 'remove';

/**
 * Wallet and security screen (screen 19):
 * - Back button + title
 * - Grouped Card:
 *   1. Wallet address -> shortAddress (copies + toast)
 *   2. Network -> Solana devnet
 *   3. Recovery -> Sign in with Google (opens screen 32)
 *   4. View on Explorer -> opens browser
 *   5. Connected apps -> None > (opens screen 33)
 * - Danger zone:
 *   - "Danger zone" caption
 *   - "Remove from this phone" button (opens screen 31)
 */
export default function ManageWalletScreen() {
  const toast = useToast();
  const { wallet, dispatch } = useAppState();
  const address = wallet.address ?? '';
  // An MWA wallet's key lives in the wallet app, so recovery and removal mean something different from the device test wallet.
  const external = wallet.kind === 'mwa';
  const [sheet, setSheet] = useState<Sheet>(null);
  const close = () => setSheet(null);

  const copyAddress = async () => {
    if (!address) return;
    await Clipboard.setStringAsync(address);
    toast.show('Copied');
  };

  const handleRemove = async () => {
    await wallet.signOut();
    dispatch({ type: 'resetOnboarding' });
    if (router.canDismiss()) router.dismissAll();
    router.replace('/onboarding');
  };

  return (
    <Screen header={<AppHeader title="Wallet and security" />}>
      <View style={styles.body}>
        {/* Main Settings Card */}
        <Card style={styles.card}>
          <Touchable
            onPress={copyAddress}
            style={styles.row}
            accessibilityRole="button"
            accessibilityLabel={`Copy wallet address ${address}`}
          >
            <Text variant="bodyMedium" color={colors.text.secondary}>Wallet address</Text>
            <Text variant="body" color={colors.text.primary}>{address ? shortAddress(address) : '—'}</Text>
          </Touchable>

          <View style={styles.divider} />

          <View style={styles.row}>
            <Text variant="bodyMedium" color={colors.text.secondary}>Network</Text>
            <Text variant="body" color={colors.text.primary}>{`Solana ${NETWORK}`}</Text>
          </View>

          <View style={styles.divider} />

          {external ? (
            <View style={styles.row}>
              <Text variant="bodyMedium" color={colors.text.secondary}>Recovery</Text>
              <Text variant="body" color={colors.text.primary}>In your wallet app</Text>
            </View>
          ) : (
            <Touchable
              onPress={() => setSheet('recovery')}
              style={styles.row}
              accessibilityRole="button"
              accessibilityLabel="Wallet recovery details"
            >
              <Text variant="bodyMedium" color={colors.text.secondary}>Recovery</Text>
              <Text variant="body" color={colors.text.primary}>
                Key on this phone
              </Text>
            </Touchable>
          )}

          <View style={styles.divider} />

          <Touchable
            onPress={() => openExplorer(explorerAddressUrl(address))}
            style={styles.row}
            accessibilityRole="button"
            accessibilityLabel="View wallet on Solana explorer"
          >
            <Text variant="bodyMedium" color={colors.text.secondary}>View on Explorer</Text>
            <Icon name="external" size="sm" color={colors.text.muted} />
          </Touchable>

          <View style={styles.divider} />

          <Touchable
            onPress={() => setSheet('apps')}
            style={styles.row}
            accessibilityRole="button"
            accessibilityLabel="Connected apps"
          >
            <Text variant="bodyMedium" color={colors.text.primary}>Connected apps</Text>
            <View style={styles.rowRight}>
              <Text variant="body" color={colors.text.muted}>None</Text>
              <Icon name="forward" size="sm" color={colors.text.muted} />
            </View>
          </Touchable>
        </Card>

        {/* Danger zone */}
        <View style={styles.dangerZone}>
          <Text variant="captionStrong" color={colors.text.secondary} style={styles.dangerLabel}>
            Danger zone
          </Text>
          <Button
            label={external ? 'Disconnect wallet' : 'Remove from this phone'}
            kind="destructive"
            onPress={() => setSheet('remove')}
          />
        </View>
      </View>

      {/* Sheets matching screens 31, 32, 33 */}
      <WalletRecoverySheet visible={sheet === 'recovery'} onClose={close} />
      <ConnectedAppsSheet visible={sheet === 'apps'} onClose={close} />
      <RemoveWalletSheet visible={sheet === 'remove'} onClose={close} onRemove={handleRemove} external={external} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: space.xxl,
    paddingTop: space.xs,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.card,
    paddingVertical: space.xxs,
    paddingHorizontal: space.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.hairline,
  },
  dangerZone: {
    gap: space.sm,
    marginTop: space.sm,
  },
  dangerLabel: {
    paddingHorizontal: space.xxs,
  },
});
