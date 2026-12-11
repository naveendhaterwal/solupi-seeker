import { useEffect, useState } from 'react';
import { getSgt } from '@/api/market';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import {
  AboutSheet,
  Avatar,
  Button,
  Card,
  ConfirmationSheet,
  HelpSheet,
  Icon,
  LogOutSheet,
  Screen,
  ServerSheet,
  Text,
  TextButton,
  Touchable,
  useToast,
  StatusBadge,
} from '@/components';
import { NETWORK } from '@/data/mock';
import { getApiUrl } from '@/lib/apiUrl';
import { shortAddress } from '@/lib/format';
import { useAppState, useIdentity } from '@/state/AppState';
import { brandArt, colors, layout, radius, space } from '@/theme';

/**
 * Profile tab (screen 18):
 * - Centered Avatar initials
 * - Name and subtitle
 * - Grouped Card:
 *   1. Wallet and security -> shortAddress
 *   2. Network -> Solana devnet
 *   3. Hide balances -> Off / On
 *   4. About SolUPI -> app version from app.json
 *   5. Help and support
 *   6. Server -> backend host, web only (the app ships with its server built in)
 * - Button: Log out (destructive red text pill, opens Log out sheet screen 30)
 */
/** From app.json via expo-constants, so the About row can't drift from the build (anti-slop C6). */
const APP_VERSION = `v${Constants.expoConfig?.version ?? '?'}`;

export default function ProfileScreen() {
  const { prefs, dispatch, wallet } = useAppState();
  const me = useIdentity();
  const toast = useToast();
  const address = wallet.address ?? '';
  // Seeker owners (wallet holds a Seeker Genesis Token, checked on mainnet) get a badge. A failed check shows nothing.
  const [hasSgt, setHasSgt] = useState(false);
  useEffect(() => {
    if (!address) return;
    let live = true;
    getSgt(address)
      .then((r) => live && setHasSgt(r.hasSgt))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [address]);

  const [sheet, setSheet] = useState<null | 'about' | 'logout' | 'help' | 'server' | 'reset'>(null);
  const [server, setServer] = useState(getApiUrl);
  const close = () => setSheet(null);

  const toggleHideBalance = () => {
    const next = !prefs.hideBalance;
    dispatch({ type: 'setPref', patch: { hideBalance: next } });
    if (next) toast.show('Balances hidden');
  };

  const handleLogOut = async () => {
    await wallet.signOut();
    dispatch({ type: 'resetOnboarding' });
    if (router.canDismiss()) router.dismissAll();
    router.replace('/onboarding');
  };

  // Deletes this phone's wallet key and all app state, then starts again at "Create wallet".
  // The Server address is kept: it's device setup, not user data.
  const handleReset = async () => {
    await wallet.reset();
    dispatch({ type: 'resetApp' });
    if (router.canDismiss()) router.dismissAll();
    router.replace('/onboarding');
  };

  return (
    <Screen edges={['top']} scroll contentStyle={styles.screenContent} padded={false}>
      <View style={styles.body}>
        {/* Identity Hero */}
        <View style={styles.identity}>
          {/* A device test wallet has no person behind it: show a wallet, not placeholder initials (anti-slop V13). */}
          {me.demo
            ? <Image source={brandArt.profileWallet} style={styles.walletArt} contentFit="contain" accessibilityLabel="Wallet on this phone" />
            : <Avatar initials={me.initials} size={layout.profileMark} />}
          <View style={styles.nameBlock}>
            <Text variant="title" color={colors.text.primary} align="center">
              {me.name}
            </Text>
            <Text variant="body" color={colors.text.secondary} align="center">
              {/* A wallet connected over Mobile Wallet Adapter keeps its key in the wallet app; SolUPI never signs anyone in. */}
              {me.demo ? 'Test wallet on this phone' : (me.email ?? 'Connected with Mobile Wallet Adapter')}
            </Text>
            {hasSgt ? <StatusBadge status="completed" label="Seeker" /> : null}
          </View>
        </View>

        {/* Grouped Settings Card */}
        <Card style={styles.card}>
          <Touchable
            onPress={() => router.push('/wallet/manage')}
            style={styles.row}
            accessibilityRole="button"
            accessibilityLabel="Wallet and security"
          >
            <Text variant="bodyMedium" color={colors.text.primary}>Wallet and security</Text>
            <Text variant="body" color={colors.text.secondary}>{address ? shortAddress(address) : '—'}</Text>
          </Touchable>

          <View style={styles.divider} />

          <View style={styles.row}>
            <Text variant="bodyMedium" color={colors.text.primary}>Network</Text>
            <Text variant="body" color={colors.text.secondary}>{`Solana ${NETWORK}`}</Text>
          </View>

          <View style={styles.divider} />

          <Touchable
            onPress={toggleHideBalance}
            style={styles.row}
            accessibilityRole="button"
            accessibilityLabel="Toggle hide balances"
          >
            <Text variant="bodyMedium" color={colors.text.primary}>Hide balances</Text>
            <Text variant="body" color={colors.text.secondary}>{prefs.hideBalance ? 'On' : 'Off'}</Text>
          </Touchable>

          <View style={styles.divider} />

          <Touchable
            onPress={() => setSheet('about')}
            style={styles.row}
            accessibilityRole="button"
            accessibilityLabel="About SolUPI"
          >
            <Text variant="bodyMedium" color={colors.text.primary}>About SolUPI</Text>
            <Text variant="body" color={colors.text.secondary}>{APP_VERSION}</Text>
          </Touchable>

          <View style={styles.divider} />

          <Touchable
            onPress={() => setSheet('help')}
            style={styles.row}
            accessibilityRole="button"
            accessibilityLabel="Help and support"
          >
            <Text variant="bodyMedium" color={colors.text.primary}>Help and support</Text>
            <Icon name="forward" size="sm" color={colors.text.muted} />
          </Touchable>

          <View style={styles.divider} />

          <Touchable
            onPress={() => setSheet('server')}
            style={styles.row}
            accessibilityRole="button"
            accessibilityLabel={`Server, ${serverHost(server)}`}
          >
            <Text variant="bodyMedium" color={colors.text.primary}>Server</Text>
            <Text variant="body" color={colors.text.secondary} numberOfLines={1} style={styles.value}>{serverHost(server)}</Text>
          </Touchable>
        </Card>

        {/* Log out CTA button */}
        <View style={styles.actionWrap}>
          <Button
            label="Log out"
            kind="destructive"
            onPress={() => setSheet('logout')}
          />
          <View style={styles.reset}>
            <TextButton label="Reset app" onPress={() => setSheet('reset')} />
          </View>
        </View>
      </View>

      {/* Sheets matching screens 25, 29, 30 */}
      <AboutSheet visible={sheet === 'about'} onClose={close} />
      <HelpSheet visible={sheet === 'help'} onClose={close} />
      <LogOutSheet visible={sheet === 'logout'} onClose={close} onLogOut={handleLogOut} />
      <ConfirmationSheet
        visible={sheet === 'reset'}
        onClose={close}
        onConfirm={() => {
          close();
          void handleReset();
        }}
        destructive
        icon="trash"
        title="Reset SolUPI?"
        body="This deletes the wallet on this phone and its devnet funds, logs you out and starts SolUPI from the beginning. It can’t be undone."
        confirmLabel="Reset app"
      />
      <ServerSheet
        visible={sheet === 'server'}
        onClose={close}
        onSaved={(url) => {
          setServer(url);
          toast.show('Server saved');
        }}
      />
    </Screen>
  );
}

/** "https://abc-def.trycloudflare.com" → "abc-def.trycloudflare.com". */
const serverHost = (url: string) => url.replace(/^https?:\/\//, '');

const styles = StyleSheet.create({
  screenContent: {
    paddingHorizontal: space.xl,
    paddingTop: space.xl,
    paddingBottom: space.xxl,
  },
  body: {
    gap: space.xxl,
  },
  /** Unclipped square (a circle would cut the wallet's corners); its ground is colors.bg, the page colour. */
  walletArt: { width: layout.profileMark, height: layout.profileMark },
  identity: {
    alignItems: 'center',
    gap: space.md,
    paddingTop: space.sm,
  },
  nameBlock: {
    alignItems: 'center',
    gap: space.xxs,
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
  value: { flexShrink: 1, minWidth: 0, marginLeft: space.md },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.hairline,
  },
  actionWrap: {
    marginTop: space.xs,
    gap: space.md,
  },
  reset: { alignItems: 'center' },
});
