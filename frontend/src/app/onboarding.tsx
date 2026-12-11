import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Button, Text, Touchable } from '@/components';
import { logger } from '@/lib/remoteLogger';
import { useAppState } from '@/state/AppState';
import { colors, layout, motion, onboardingHeroes, radius, space } from '@/theme';

type Page = { title: string; body: string; alt: string };

export default function OnboardingScreen() {
  const { width } = useWindowDimensions();
  const { wallet } = useAppState();
  const [signInError, setSignInError] = useState<string | null>(null);
  const [requested, setRequested] = useState(false);
  const pager = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  // Each slide's motion plays once, the first time it becomes the active page.
  // Horizontal pages don't inherit the pager's height, so measure it once.
  const [pageHeight, setPageHeight] = useState(0);
  // The hero is square and full-bleed, shrunk only on short screens. Every page uses the same size,
  // so the three crops sit edge to edge and the ribbon stays continuous mid-swipe.
  const [artHeight, setArtHeight] = useState(0);
  const heroSize = artHeight ? Math.min(width, artHeight) : width;

  const PAGES: Page[] = [
    {
      title: 'Your crypto.\nIndia’s UPI network.',
      body: 'Pay any UPI QR in India straight from your Solana wallet.',
      alt: 'A wallet with coins, the start of a ribbon that runs through the next slides',
    },
    {
      title: 'Scan any\nUPI QR.',
      body: 'Scan the shop’s QR and see the amount in rupees before you approve.',
      alt: 'A UPI QR code inside scanner corners, on the same ribbon',
    },
    {
      title: 'Pay with\nany token.',
      body: 'Use SOL, BONK, JUP, SKR or USDC while the shop gets rupees over UPI.',
      alt: 'Token coins landing on a rupee tile, where the ribbon ends'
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

  const isLast = index === PAGES.length - 1;
  const goTo = (page: number) => {
    pager.current?.scrollTo({ x: page * width, animated: true });
    setIndex(page);
  };

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(e.nativeEvent.contentOffset.x / width);
    setIndex(next);
  };

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      {/* Top bar (reference layout): page dots centred, Skip on the right until the last page. */}
      <View style={styles.top}>
        <View style={styles.dots} accessibilityLabel={`Page ${index + 1} of ${PAGES.length}`}>
          {PAGES.map((p, i) => (
            <View key={p.title} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
        {!isLast && (
          <Touchable style={styles.skip} onPress={() => goTo(PAGES.length - 1)} accessibilityRole="button" accessibilityLabel="Skip to connect wallet">
            <Text variant="label" tone="secondary">Skip</Text>
          </Touchable>
        )}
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
          <View key={p.title} style={[styles.page, { width, height: pageHeight || undefined }]} accessibilityLabel={`Step ${i + 1} of ${PAGES.length}`}>
            {/* One colour: orange belongs to the Connect button only (90/10 rule). */}
            <Text variant="headline" accessibilityRole="header" numberOfLines={2} align="center">
              {p.title}
            </Text>
            <Text variant="body" tone="secondary" align="center" style={styles.body}>
              {p.body}
            </Text>
            <View style={styles.artWrap} onLayout={i === 0 ? (e) => setArtHeight(e.nativeEvent.layout.height) : undefined}>
              {/* Only the first hero settles in: on later pages the swipe itself is the motion, so a fade there
                  would slide in a blank hole first (interrupt-ui). */}
              <Reveal play kind={i === 0 ? 'settle' : 'none'}>
                <Image source={onboardingHeroes[i]} style={{ width, height: heroSize }} contentFit="cover" accessibilityLabel={p.alt} />
              </Reveal>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={styles.bottom}>
        {/* Next → Next → Connect wallet. Orange appears only on the last page's wallet action. */}
        <View style={styles.signIn}>
          {isLast ? (
            <Button
              label={createLabel}
              icon="wallet"
              loading={busy}
              disabled={busy}
              onPress={open}
              style={styles.cta}
              accessibilityLabel={`${createLabel} on Solana devnet`}
            />
          ) : (
            <Button label="Next" kind="secondary" onPress={() => goTo(index + 1)} style={styles.cta} accessibilityLabel={`Next, page ${index + 2} of ${PAGES.length}`} />
          )}
          {!isLast ? (
            <Text variant="caption" tone="secondary" align="center">
              {' '}
            </Text>
          ) : errorText ? (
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

const CTA_WIDTH = 240;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  top: { height: layout.headerHeight, alignItems: 'center', justifyContent: 'center', paddingHorizontal: layout.screenX },
  skip: { position: 'absolute', right: layout.screenX - space.sm, minHeight: layout.touch, minWidth: layout.touch, paddingHorizontal: space.sm, alignItems: 'center', justifyContent: 'center' },
  // Same width on every page, centred: the button swaps label (Next → Connect wallet) without the layout jumping.
  cta: { alignSelf: 'center', width: CTA_WIDTH },
  hidden: { opacity: 0 },
  // Top → headline 32 (no empty header bar), headline → body 12, body → visual 24 (rad-spacing).
  page: { paddingHorizontal: layout.screenX, paddingTop: space.xl, alignItems: 'center' },
  body: { marginTop: space.sm, maxWidth: 300 },
  // The one visual is centred in the space left between the text and the dots, so there is no dead band.
  // Full-bleed (cancels the page gutter) so each crop meets the next at the screen edge.
  artWrap: { flex: 1, minHeight: 0, alignSelf: 'stretch', marginHorizontal: -layout.screenX, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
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
