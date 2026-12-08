import { useEffect, useRef, type ReactNode } from 'react';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { openSession } from '@/api/payments';
import { DemoWalletProvider } from './demo';
import { MwaWalletProvider } from './mwa';
import { useWallet } from './WalletContext';

const useMwa =
  Platform.OS === 'android' && Constants.executionEnvironment !== 'storeClient';

/**
 * Selects Mobile Wallet Adapter on native Android dev builds, and the local
 * devnet demo wallet on web / Expo Go / iOS.
 */
export function WalletProvider({ children }: { children: ReactNode }) {
  if (useMwa) {
    return (
      <MwaWalletProvider>
        <SessionSync />
        {children}
      </MwaWalletProvider>
    );
  }
  return (
    <DemoWalletProvider>
      <SessionSync />
      {children}
    </DemoWalletProvider>
  );
}

/** Once a wallet is ready, tell the backend who owns it (verified server-side). Best effort. */
function SessionSync() {
  const { status, address, getIdentityToken } = useWallet();
  const synced = useRef<string | null>(null);
  useEffect(() => {
    if (status !== 'ready' || !address || synced.current === address) return;
    synced.current = address;
    getIdentityToken()
      .then((token) => (token ? openSession(token, address) : null))
      .catch((err) => {
        synced.current = null;
        if (__DEV__) console.warn('[AUTH] Session not registered:', err.message);
      });
  }, [status, address, getIdentityToken]);
  return null;
}
