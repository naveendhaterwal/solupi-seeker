import { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as WebBrowser from 'expo-web-browser';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Platform, StyleSheet } from 'react-native';
import { colors, fonts, motion } from '@/theme';
import { ToastProvider } from '@/components/feedback/Toast';
import { PortalProvider } from '@/components/overlays/Portal';
import { PageEnter } from '@/components/motion/PageEnter';
import { AppStateProvider } from '@/state/AppState';
import { WalletProvider } from '@/wallet';
import { logger } from '@/lib/remoteLogger';
import { loadApiUrl } from '@/lib/apiUrl';

WebBrowser.maybeCompleteAuthSession();
logger.installGlobalLogger();

SplashScreen.preventAutoHideAsync();

/** Screens where leaving mid-payment would be harmful: no swipe-back. */
const LOCKED = { gestureEnabled: false } as const;

export default function RootLayout() {
  const [loaded, error] = useFonts({
    [fonts.regular]: require('../../assets/fonts/GeneralSans-Regular.otf'),
    [fonts.medium]: require('../../assets/fonts/GeneralSans-Medium.otf'),
    [fonts.semibold]: require('../../assets/fonts/GeneralSans-Semibold.otf'),
    // Inter is used for money only (tabular figures).
    [fonts.figures]: require('@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf'),
    [fonts.figuresSemibold]: require('@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf'),
  });

  // A server saved in Profile → Server must be in place before the first request.
  const [apiReady, setApiReady] = useState(false);
  useEffect(() => {
    void loadApiUrl().finally(() => setApiReady(true));
  }, []);

  useEffect(() => {
    if ((loaded || error) && apiReady) SplashScreen.hideAsync();
  }, [loaded, error, apiReady]);

  if ((!loaded && !error) || !apiReady) return null;

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <WalletProvider>
          <AppStateProvider>
            <ToastProvider>
              <PortalProvider>
                <Stack
                  // Web has no native push, so each pushed screen gets the page-enter motion instead.
                  screenLayout={Platform.OS === 'web' ? ({ children }) => <PageEnter>{children}</PageEnter> : undefined}
                  screenOptions={{
                    headerShown: false,
                    contentStyle: { backgroundColor: colors.bg },
                    // Snappy fade on web (250ms duration.fast); iOS slide on native.
                    animation: Platform.select({ web: 'fade', default: 'ios_from_right' }),
                    animationDuration: motion.duration.fast,
                    // Off on purpose. With the screen below frozen, a pushed screen (Confirm, Processing) rendered
                    // but its mount effects didn't run until the next touch on Android: no quote, no Spend Guard,
                    // no wallet hand-off. Measured on device: the quote request reached the server only when the
                    // screen was tapped. The stack is shallow, so keeping screens below live costs little.
                    freezeOnBlur: false,
                  }}
                >
                  <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
                  <Stack.Screen name="pay/scan" options={{ animation: 'fade_from_bottom', contentStyle: { backgroundColor: colors.scanner.backdrop } }} />
                  <Stack.Screen name="pay/processing" options={{ ...LOCKED, animation: 'fade' }} />
                  <Stack.Screen name="pay/upi-processing" options={{ ...LOCKED, animation: 'fade' }} />
                  <Stack.Screen name="pay/success" options={{ ...LOCKED, animation: 'fade' }} />
                </Stack>
              </PortalProvider>
            </ToastProvider>
          </AppStateProvider>
        </WalletProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
