import { useEffect, useRef, type ReactNode } from 'react';
import { openSession } from '@/api/payments';
import { DemoWalletProvider } from './demo';
import { useWallet } from './WalletContext';

/** The wallet is a Solana devnet key stored on this device (see demo.tsx); the same one on every launch. */
export function WalletProvider({ children }: { children: ReactNode }) {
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
