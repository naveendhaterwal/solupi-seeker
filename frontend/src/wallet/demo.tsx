import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Keypair, type Connection, type Transaction } from '@solana/web3.js';
import { demoKeyStore } from './demoKeyStore';
import { WalletContext } from './WalletContext';
import { WalletError, type WalletService, type WalletStatus } from './types';

const KEY = 'solupi.demo.wallet.v1';
const SIGNED_IN = 'solupi.demo.signedIn.v1';

/**
 * The wallet: a devnet-only keypair stored on this device (Android Keystore via
 * SecureStore; localStorage on web). It signs real devnet transactions that the
 * backend verifies on-chain. Nothing exists until the user
 * taps "Create wallet". Signing out keeps the key ("Open my wallet" restores it);
 * reset() deletes it.
 */
export function DemoWalletProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<WalletStatus>('initializing');
  const [keypair, setKeypair] = useState<Keypair | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hasLocalWallet, setHasLocalWallet] = useState(false);

  const loadKey = useCallback(async (create: boolean) => {
    const saved = await demoKeyStore.get(KEY);
    if (saved) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(saved) as number[]));
    if (!create) return null;
    const kp = Keypair.generate();
    await demoKeyStore.set(KEY, JSON.stringify([...kp.secretKey]));
    return kp;
  }, []);

  // Restore only: a wallet that was never created stays signed out until onboarding creates it.
  useEffect(() => {
    (async () => {
      const kp = await loadKey(false);
      const signedIn = (await demoKeyStore.get(SIGNED_IN)) === '1';
      setHasLocalWallet(kp !== null);
      if (kp && signedIn) {
        setKeypair(kp);
        setStatus('ready');
      } else {
        setStatus('signedOut');
      }
    })().catch(() => setStatus('signedOut'));
  }, [loadKey]);

  const openWallet = useCallback(async () => {
    setError(null);
    setStatus('creatingWallet');
    try {
      const kp = await loadKey(true);
      await demoKeyStore.set(SIGNED_IN, '1');
      setKeypair(kp);
      setHasLocalWallet(true);
      setStatus('ready');
    } catch {
      setError('Your wallet couldn’t be loaded.');
      setStatus('error');
      throw new WalletError('WALLET_UNAVAILABLE', 'Your wallet couldn’t be loaded.');
    }
  }, [loadKey]);

  const signOut = useCallback(async () => {
    await demoKeyStore.remove(SIGNED_IN);
    setKeypair(null);
    setStatus('signedOut');
  }, []);

  const reset = useCallback(async () => {
    await demoKeyStore.remove(SIGNED_IN);
    await demoKeyStore.remove(KEY);
    setKeypair(null);
    setHasLocalWallet(false);
    setStatus('signedOut');
  }, []);

  const signAndSendTransaction = useCallback(
    async (tx: Transaction, connection: Connection) => {
      if (!keypair) throw new WalletError('WALLET_UNAVAILABLE', 'Your wallet couldn’t be loaded.');
      try {
        tx.partialSign(keypair);
        return await connection.sendRawTransaction(tx.serialize());
      } catch (err) {
        throw new WalletError('TRANSACTION_FAILED', (err as Error).message);
      }
    },
    [keypair],
  );

  const address = keypair?.publicKey.toBase58() ?? null;
  const value = useMemo<WalletService>(
    () => ({
      kind: 'demo',
      status,
      error,
      user: address ? { id: `demo:${address}`, name: 'Devnet wallet', email: null } : null,
      address,
      hasLocalWallet,
      openWallet,
      signOut,
      reset,
      getIdentityToken: async () => (address ? `demo:${address}` : null),
      signAndSendTransaction,
    }),
    [status, error, address, hasLocalWallet, openWallet, signOut, reset, signAndSendTransaction],
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}
