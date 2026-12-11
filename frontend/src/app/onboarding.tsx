import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Avatar, Button, Card, Icon, QRCodeCard, ScannerFrame, Text } from '@/components';
import { parties } from '@/data/mock';
import { formatINR } from '@/lib/format';
import { logger } from '@/lib/remoteLogger';
import { useAppState } from '@/state/AppState';
import { colors, layout, logos, motion, radius, space, tokenLogos, type IconName } from '@/theme';

type Page = { title: string; body: string; Art: (p: { play: boolean }) => ReactNode };

export default function OnboardingScreen() {
  const { width } = useWindowDimensions();
  const { wallet } = useAppState();
  const [signInError, setSignInError] = useState<string | null>(null);
  const [requested, setRequested] = useState(false);
  const pager = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  // Each slide's motion plays once, the first time it becomes the active page.
  const [played, setPlayed] = useState<ReadonlySet<number>>(() => new Set([0]));
  // Horizontal pages don't inherit the pager's height, so measure it once.
  const [pageHeight, setPageHeight] = useState(0);

  const PAGES: Page[] = [
    {
      title: 'Your crypto.\nIndia’s UPI network.',
      body: 'Pay any UPI QR in India straight from your Solana wallet.',
      Art: PathArt,
    },
    {
      title: 'Scan any\nUPI QR.',
      body: 'Scan the shop’s QR and see the amount in rupees before you approve.',
      Art: ScanArt,
    },
    {
      title: 'Pay with\nany token.',
      body: 'Use SOL, BONK, JUP, SKR or USDC while the shop gets rupees over UPI.',
      Art: PreviewCard,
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

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(e.nativeEvent.contentOffset.x / width);
    setIndex(next);
    setPlayed((prev) => (prev.has(next) ? prev : new Set(prev).add(next)));
  };

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />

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
          <View key={p.title} style={[styles.page, { width, height: pageHeight || undefined }]} accessibilityLabel={`Step ${i + 1} of ${PAGES.length}`}>
            {/* One colour: orange belongs to the Connect button only (90/10 rule). */}
            <Text variant="headline" accessibilityRole="header" numberOfLines={2}>
              {p.title}
            </Text>
            <Text variant="body" tone="secondary" style={styles.body}>
              {p.body}
            </Text>
            <View style={styles.artWrap}>
              <p.Art play={played.has(i)} />
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={styles.bottom}>
        <View style={styles.dots} accessibilityLabel={`Page ${index + 1} of ${PAGES.length}`}>
          {PAGES.map((p, i) => (
            <View key={p.title} style={[styles.dot, i === index && styles.dotActive]} />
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
                  ? 'Your wallet approves every payment.'
                  : 'Devnet test wallet. No sign-up.'}
            </Text>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

/** Page 1: where the money goes, drawn with the app's own icon discs. */
function PathArt({ play }: { play: boolean }) {
  const steps: { icon: IconName; title: string; detail: string; primary?: boolean }[] = [
    { icon: 'wallet', title: 'Any token in your wallet', detail: 'SOL, BONK, JUP, SKR or USDC' },
    { icon: 'scan', title: 'SolUPI', detail: 'Converts and settles', primary: true },
    { icon: 'store', title: '₹ to any UPI merchant', detail: 'Over UPI' },
  ];
  return (
    <View style={styles.pathWrap} accessible accessibilityLabel="Any token in your wallet, through SolUPI, to rupees at any UPI merchant">
      <Card style={styles.path}>
      {steps.map((st, i) => (
        <Reveal key={st.title} play={play} kind="step" delay={i * motion.duration.stagger * 2}>
          <View style={styles.pathRow}>
            {/* The SolUPI disc settles in last: it is the step this app owns. */}
            <Reveal play={play} kind={st.primary ? 'settle' : 'none'} delay={steps.length * motion.duration.stagger * 2}>
              <View style={[styles.pathDisc, st.primary && styles.pathDiscPrimary]}>
                <Icon name={st.icon} color={st.primary ? colors.selected.onSolid : colors.text.primary} />
              </View>
            </Reveal>
            <View style={styles.flex}>
              <Text variant="bodyMedium">{st.title}</Text>
              <Text variant="caption" tone="secondary">{st.detail}</Text>
            </View>
          </View>
          {i < steps.length - 1 && <View style={styles.pathLine} />}
        </Reveal>
      ))}
      </Card>
    </View>
  );
}

/** Page 2: the scanner frame from the Scan screen around a real UPI-style QR. */
function ScanArt({ play }: { play: boolean }) {
  return (
    <View style={styles.scanArt} accessible accessibilityLabel="A UPI QR inside the SolUPI scanner frame">
      <Reveal play={play} kind="settle">
        <ScannerFrame size={SCAN_SIZE}>
          <View style={styles.scanQr}>
            <QRCodeCard value="upi://pay?pa=merchant@upi&pn=Example%20Store" size={SCAN_QR} />
          </View>
        </ScannerFrame>
      </Reveal>
    </View>
  );
}

/** Page 3: a slice of the confirm screen, built from the same components and labelled as an example. No prices: those are live on Confirm. */
const PAY_WITH: { symbol: string; logo: keyof typeof tokenLogos }[] = [
  { symbol: 'SOL', logo: 'sol' },
  { symbol: 'BONK', logo: 'bonk' },
  { symbol: 'JUP', logo: 'jup' },
  { symbol: 'USDC', logo: 'usdc' },
];

function PreviewCard({ play }: { play: boolean }) {
  const cafe = parties.solupiCafe;
  return (
    <View style={styles.previewWrap} accessible accessibilityLabel={`Example: pay ${formatINR(1000)} to ${cafe.name} with SOL, BONK, JUP, SKR or USDC`}>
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
        <View style={styles.previewRule} />
        <Text variant="amountL">{formatINR(1000)}</Text>
        <View style={styles.quoteLine}>
          <Text variant="caption" tone="secondary">Pay with</Text>
          {PAY_WITH.map((t, i) => (
            // The first chip reads as the picked token, in the same ivory as the real picker.
            <Reveal key={t.symbol} play={play} kind={i === 0 ? 'lift' : 'none'} delay={motion.duration.quick}>
              <View style={[styles.payChip, i === 0 && styles.payChipSelected]}>
                <Image source={tokenLogos[t.logo]} style={styles.payChipLogo} accessible={false} />
                <Text variant="captionMedium">{t.symbol}</Text>
              </View>
            </Reveal>
          ))}
          <View style={styles.payChip}>
            <Avatar size={PAY_LOGO} initials="SK" />
            <Text variant="captionMedium">SKR</Text>
          </View>
        </View>
      </Card>
    </View>
  );
}

/**
 * One-shot slide motion: transform + opacity only, plays when `play` first turns true,
 * and renders still (fully visible) under reduce-motion. Before it plays the part is hidden,
 * so the user never sees it pop from visible → hidden → visible mid-swipe.
 */
function Reveal({ play, kind, delay = 0, style, children }: { play: boolean; kind: 'step' | 'settle' | 'lift' | 'none'; delay?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const reduce = useReducedMotion();
  if (reduce || kind === 'none') return <View style={style}>{children}</View>;
  if (!play) return <View style={[style, styles.hidden]}>{children}</View>;
  return (
    <Animated.View
      style={[
        style,
        {
          animationName: motion.keyframes[kind],
          animationDuration: kind === 'lift' ? motion.duration.quick + motion.duration.stagger : motion.duration.fast,
          animationDelay: delay,
          animationTimingFunction: motion.css.smoothOut,
          animationFillMode: 'backwards',
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const PAY_LOGO = 18;
const SCAN_SIZE = 248;
const SCAN_QR = 176;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  hidden: { opacity: 0 },
  // Top → headline 32 (no empty header bar), headline → body 12, body → visual 24 (rad-spacing).
  page: { paddingHorizontal: layout.screenX, paddingTop: space.xxl },
  body: { marginTop: space.sm, maxWidth: 340 },
  // The one visual is centred in the space left between the text and the dots, so there is no dead band.
  artWrap: {
    flex: 1,
    minHeight: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space.xl,
  },
  pathWrap: { alignSelf: 'stretch' },
  // Ivory-tinted 1dp edge (ChatGPT 90/10 pass): marks the SolUPI flow without filling it.
  path: { padding: space.lg, borderColor: colors.ivoryTint },
  pathRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  pathDisc: { width: layout.avatar, height: layout.avatar, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.hairline },
  // Ivory, not orange: orange belongs to the one button. Ivory is the 10% that marks "this is SolUPI" / "selected".
  pathDiscPrimary: { backgroundColor: colors.selected.solid, borderColor: colors.selected.solid },
  pathLine: { width: layout.hairline * 2, height: space.lg, marginLeft: layout.avatar / 2 - layout.hairline, backgroundColor: colors.hairline },
  scanArt: { alignItems: 'center', justifyContent: 'center' },
  scanQr: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card },
  example: { marginBottom: space.xs, letterSpacing: 1 },
  previewWrap: { alignSelf: 'stretch' },
  preview: { gap: space.sm, padding: space.md },
  quoteLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.xs },
  payChip: { flexDirection: 'row', alignItems: 'center', gap: space.xxs, paddingHorizontal: space.xs, paddingVertical: space.xxs, borderRadius: radius.pill, backgroundColor: colors.chip },
  payChipSelected: { borderWidth: 1, borderColor: colors.selected.border, backgroundColor: colors.selected.bg },
  payChipLogo: { width: PAY_LOGO, height: PAY_LOGO, borderRadius: PAY_LOGO / 2 },
  previewRule: { height: layout.hairline, backgroundColor: colors.ivoryTint },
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
  dotActive: { width: 24, backgroundColor: colors.selected.solid },
});
