import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Avatar, Button, Card, Icon, QRCodeCard, ScannerFrame, Text } from '@/components';
import { RATE, parties } from '@/data/mock';
import { formatINR, inrToUsdc } from '@/lib/format';
import { logger } from '@/lib/remoteLogger';
import { useAppState } from '@/state/AppState';
import { colors, layout, logos, radius, space, type IconName } from '@/theme';

type Page = { lead: string; accent: string; body: string; art: ReactNode };

export default function OnboardingScreen() {
  const { width } = useWindowDimensions();
  const { wallet } = useAppState();
  const [signInError, setSignInError] = useState<string | null>(null);
  const [requested, setRequested] = useState(false);
  const pager = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  // Horizontal pages don't inherit the pager's height, so measure it once.
  const [pageHeight, setPageHeight] = useState(0);

  const PAGES: Page[] = [
    {
      lead: 'Your crypto.',
      accent: 'India’s payment network.',
      body: 'Pay any UPI QR in India from your Solana wallet, priced in rupees by CoinGecko.',
      art: <PathArt />,
    },
    {
      lead: 'Scan any',
      accent: 'UPI QR.',
      body: "Scan the shop's UPI QR. You see the amount in rupees before you pay.",
      art: <ScanArt />,
    },
    {
      lead: 'Pay with',
      accent: 'any token.',
      body: 'Pay with SOL, USDC or another token. You approve it in your wallet. SolUPI pays the shop in rupees over UPI.',
      art: <PreviewCard />,
    },
  ];

  const busy = wallet.status === 'signingIn' || wallet.status === 'creatingWallet';
  // After Log out the key is still on the phone; after Reset it's gone and a new one is made.
  const createLabel = wallet.hasLocalWallet
    ? 'Open my wallet'
    : wallet.kind === 'mwa'
      ? 'Connect wallet'
      : 'Create wallet';

  // Wallet created or opened → "Your Solana wallet is ready."
  useEffect(() => {
    if (requested && wallet.status === 'ready') {
      logger.action('Onboarding', 'Wallet is ready, navigating to wallet-ready state', { address: wallet.address });
      router.replace({ pathname: '/state/[kind]', params: { kind: 'wallet-ready' } });
    }
  }, [requested, wallet.status, wallet.address]);

  const errorText = signInError ?? (requested && wallet.status === 'error' ? (wallet.error ?? 'Your wallet couldn’t be loaded.') : null);

  const open = async () => {
    logger.action('Onboarding', `Tapped ${createLabel}`);
    setSignInError(null);
    setRequested(true);
    try {
      await wallet.openWallet();
    } catch (err) {
      setRequested(false);
      const msg = (err as Error).message || 'Your wallet couldn’t be created.';
      logger.error('Onboarding', `Wallet error: ${msg}`, err);
      setSignInError(msg);
    }
  };

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width));

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      <View style={styles.top}>
      </View>

      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll}
        onScroll={onScroll}
        scrollEventThrottle={64}
        style={styles.flex}
        onLayout={(e) => setPageHeight(e.nativeEvent.layout.height)}
      >
        {PAGES.map((p, i) => (
          <View key={p.accent} style={[styles.page, { width, height: pageHeight || undefined }]} accessibilityLabel={`Step ${i + 1} of ${PAGES.length}`}>
            <Text variant="display" accessibilityRole="header">
              {p.lead}
              {'\n'}
              <Text variant="display" tone="accent">
                {p.accent}
              </Text>
            </Text>
            <Text variant="bodyL" tone="secondary" style={styles.body}>
              {p.body}
            </Text>
            <View style={styles.artWrap}>
              {p.art}
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={styles.bottom}>
        <View style={styles.dots} accessibilityLabel={`Page ${index + 1} of ${PAGES.length}`}>
          {PAGES.map((p, i) => (
            <View key={p.accent} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
        {/* The wallet action is on the first screen; the pages above are an optional swipe-through. */}
        <View style={styles.signIn}>
          <Button
            label={createLabel}
            icon="wallet"
            loading={busy}
            disabled={busy}
            onPress={open}
            accessibilityLabel={`${createLabel} on Solana devnet`}
          />
          {errorText ? (
            <Text variant="caption" color={colors.status.error.fg} align="center" accessibilityLiveRegion="polite">
              {errorText}
            </Text>
          ) : (
            <Text variant="caption" tone="secondary" align="center">
              {wallet.hasLocalWallet
                ? 'Your devnet wallet is saved on this phone.'
                : wallet.kind === 'mwa'
                  ? 'Connect your Solana Mobile wallet on devnet.'
                  : 'A Solana devnet wallet is created on this phone. No sign-up.'}
            </Text>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

/** Page 1: where the money goes, drawn with the app's own icon discs. */
function PathArt() {
  const steps: { icon: IconName; title: string; detail: string; primary?: boolean }[] = [
    { icon: 'wallet', title: 'Crypto in your wallet', detail: 'SOL, USDC or tokens on Solana' },
    { icon: 'scan', title: 'SolUPI', detail: 'Converts and settles', primary: true },
    { icon: 'store', title: '₹ to any UPI merchant', detail: 'Over UPI' },
  ];
  return (
    <View style={styles.pathWrap} accessible accessibilityLabel="Crypto in your wallet, through SolUPI, to rupees at any UPI merchant">
      <Card style={styles.path}>
      {steps.map((st, i) => (
        <View key={st.title}>
          <View style={styles.pathRow}>
            <View style={[styles.pathDisc, st.primary && styles.pathDiscPrimary]}>
              <Icon name={st.icon} color={st.primary ? colors.action.onPrimary : colors.text.primary} />
            </View>
            <View style={styles.flex}>
              <Text variant="bodyMedium">{st.title}</Text>
              <Text variant="caption" tone="secondary">{st.detail}</Text>
            </View>
          </View>
          {i < steps.length - 1 && <View style={styles.pathLine} />}
        </View>
      ))}
      </Card>
    </View>
  );
}

/** Page 2: the scanner frame from the Scan screen around a real UPI-style QR. */
function ScanArt() {
  return (
    <View style={styles.scanArt} accessible accessibilityLabel="A UPI QR inside the SolUPI scanner frame">
      <ScannerFrame size={232}>
        <View style={styles.scanQr}>
          <QRCodeCard value="upi://pay?pa=merchant@upi&pn=Example%20Store" size={160} />
        </View>
      </ScannerFrame>
    </View>
  );
}

/** Page 3: a slice of the confirm screen, built from the same components and labelled as an example. */
function PreviewCard() {
  const cafe = parties.solupiCafe;
  const usdc = inrToUsdc(1000, RATE);
  return (
    <View style={styles.previewWrap} accessible accessibilityLabel={`Example: pay ${formatINR(1000)} to ${cafe.name} with ${usdc.toFixed(2)} USDC`}>
      <Text variant="micro" tone="secondary" style={styles.example}>Example</Text>
      <Card style={styles.preview}>
        <View style={styles.previewHead}>
          <Avatar initials={cafe.initials} size={layout.avatar + 4} />
          <View style={styles.flex}>
            <Text variant="bodyMedium">{cafe.name}</Text>
            <Text variant="caption" tone="secondary">
              {cafe.upiId}
            </Text>
          </View>
          <Image source={logos.upiWordmark} style={styles.upi} contentFit="contain" accessible={false} />
        </View>
        <Text variant="amountL">{formatINR(1000)}</Text>
        {/* One line, not the full QuoteCard: the card must fit above two sign-in buttons on ~800dp phones. */}
        <View style={styles.quoteLine}>
          <Text variant="caption" tone="secondary">You pay</Text>
          <Text variant="bodySemibold">{`${usdc.toFixed(2)} USDC`}</Text>
          <Text variant="caption" tone="secondary">{`· 1 USDC = ${formatINR(RATE)}`}</Text>
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  top: {
    height: layout.headerHeight,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingHorizontal: layout.screenX,
  },
  page: { paddingHorizontal: layout.screenX + space.xs, paddingTop: space.md },
  body: { marginTop: space.md, maxWidth: 340 },
  // Top-aligned, not centred: on short or large-font phones a centred card spilled up over the text.
  artWrap: {
    flex: 1,
    minHeight: 0,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingVertical: space.lg,
    overflow: 'hidden',
  },
  pathWrap: { alignSelf: 'stretch' },
  path: { padding: space.lg },
  pathRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  pathDisc: { width: layout.avatar, height: layout.avatar, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.hairline },
  pathDiscPrimary: { backgroundColor: colors.action.primary },
  pathLine: { width: layout.hairline * 2, height: space.lg, marginLeft: layout.avatar / 2 - layout.hairline, backgroundColor: colors.hairline },
  scanArt: { alignItems: 'center', justifyContent: 'center' },
  scanQr: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card },
  example: { marginBottom: space.xs, letterSpacing: 1 },
  previewWrap: { alignSelf: 'stretch' },
  preview: { gap: space.sm, padding: space.md },
  quoteLine: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: space.xs },
  previewHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  upi: { width: 56, height: 22 },
  bottom: {
    paddingHorizontal: layout.screenX,
    paddingBottom: space.md,
    gap: space.lg,
  },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: space.xs },
  signIn: { gap: space.sm },
  dot: {
    width: 8,
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.hairline,
  },
  dotActive: { width: 24, backgroundColor: colors.action.primary },
});
