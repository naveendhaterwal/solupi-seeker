import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { PublicKey, type Connection, type Transaction } from '@solana/web3.js';
import * as SecureStore from 'expo-secure-store';
import {
  transact,
  type Web3MobileWallet,
} from '@solana-mobile/mobile-wallet-adapter-protocol-web3js';
import {
  SolanaMobileWalletAdapterError,
  SolanaMobileWalletAdapterErrorCode,
  SolanaMobileWalletAdapterProtocolError,
  SolanaMobileWalletAdapterProtocolErrorCode,
  type AuthorizationResult,
} from '@solana-mobile/mobile-wallet-adapter-protocol';
import { WalletContext } from './WalletContext';
import { WalletError, type WalletService, type WalletStatus } from './types';

const AUTH_TOKEN_KEY = 'solupi.mwa.authToken.v1';
const ADDRESS_KEY = 'solupi.mwa.address.v1';

const APP_IDENTITY = {
  name: 'SolUPI',
  uri: 'https://sol-upi-v3.vercel.app',
  icon: 'favicon.ico',
} as const;

const MWA_CHAIN = 'solana:devnet' as const;

function base64AddressToBase58(base64Address: string): string {
  const bytes = Buffer.from(base64Address, 'base64');
  return new PublicKey(bytes).toBase58();
}

function mapMwaError(err: unknown, context: 'auth' | 'tx'): WalletError {
  if (err instanceof WalletError) return err;

  if (err instanceof SolanaMobileWalletAdapterError) {
    if (err.code === SolanaMobileWalletAdapterErrorCode.ERROR_WALLET_NOT_FOUND) {
      return new WalletError(
        'WALLET_UNAVAILABLE',
        'No MWA-compatible wallet app is installed on this phone.',
      );
    }
    if (err.code === SolanaMobileWalletAdapterErrorCode.ERROR_ASSOCIATION_CANCELLED) {
      return new WalletError('SIGN_IN_FAILED', 'Wallet connection was cancelled.');
    }
  }

  if (err instanceof SolanaMobileWalletAdapterProtocolError) {
    if (
      err.code === SolanaMobileWalletAdapterProtocolErrorCode.ERROR_AUTHORIZATION_FAILED ||
      err.code === SolanaMobileWalletAdapterProtocolErrorCode.ERROR_NOT_SIGNED
    ) {
      return new WalletError('SIGN_IN_FAILED', 'Wallet authorization was declined.');
    }
    if (
      err.code === SolanaMobileWalletAdapterProtocolErrorCode.ERROR_NOT_SUBMITTED ||
      err.code === SolanaMobileWalletAdapterProtocolErrorCode.ERROR_INVALID_PAYLOADS
    ) {
      return new WalletError('TRANSACTION_FAILED', err.message || 'Transaction was not submitted.');
    }
  }

  const msg = err instanceof Error ? err.message : 'Wallet request failed.';
  const lower = msg.toLowerCase();
  if (lower.includes('no installed wallet') || lower.includes('wallet not found')) {
    return new WalletError(
      'WALLET_UNAVAILABLE',
      'No MWA-compatible wallet app is installed on this phone.',
    );
  }
  if (lower.includes('declined') || lower.includes('cancel') || lower.includes('rejected')) {
    return new WalletError('SIGN_IN_FAILED', msg);
  }
  return new WalletError(context === 'tx' ? 'TRANSACTION_FAILED' : 'SIGN_IN_FAILED', msg);
}

async function authorizeSession(
  wallet: Web3MobileWallet,
  savedToken: string | null,
): Promise<AuthorizationResult> {
  if (savedToken) {
    try {
      return await wallet.reauthorize({
        auth_token: savedToken,
        identity: APP_IDENTITY,
      });
    } catch {
      await SecureStore.deleteItemAsync(AUTH_TOKEN_KEY).catch(() => {});
    }
  }
  return await wallet.authorize({
    chain: MWA_CHAIN,
    identity: APP_IDENTITY,
  });
}

/**
 * Solana Mobile Wallet Adapter (MWA) wallet provider for native Android dev builds.
 * Connects to an installed MWA wallet (e.g. Fake Wallet or Seeker Vault) and signs
 * devnet transactions without holding private keys in SolUPI.
 */
export function MwaWalletProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<WalletStatus>('initializing');
  const [address, setAddress] = useState<string | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hasLocalWallet, setHasLocalWallet] = useState(false);

  useEffect(() => {
    (async () => {
      const [savedToken, savedAddress] = await Promise.all([
        SecureStore.getItemAsync(AUTH_TOKEN_KEY),
        SecureStore.getItemAsync(ADDRESS_KEY),
      ]);
      const hasSaved = Boolean(savedToken && savedAddress);
      setHasLocalWallet(Boolean(savedToken));
      if (hasSaved) {
        setAuthToken(savedToken);
        setAddress(savedAddress);
        setStatus('ready');
      } else {
        setStatus('signedOut');
      }
    })().catch(() => setStatus('signedOut'));
  }, []);

  const persistSession = useCallback(async (result: AuthorizationResult) => {
    const first = result.accounts[0];
    if (!first) {
      throw new WalletError('SIGN_IN_FAILED', 'Wallet returned no accounts.');
    }
    const base58 = base64AddressToBase58(first.address);
    await Promise.all([
      SecureStore.setItemAsync(AUTH_TOKEN_KEY, result.auth_token),
      SecureStore.setItemAsync(ADDRESS_KEY, base58),
    ]);
    setAuthToken(result.auth_token);
    setAddress(base58);
    setHasLocalWallet(true);
    return base58;
  }, []);

  const openWallet = useCallback(async () => {
    setError(null);
    setStatus('signingIn');
    try {
      const savedToken = authToken ?? (await SecureStore.getItemAsync(AUTH_TOKEN_KEY));
      const result = await transact(async (w) => authorizeSession(w, savedToken));
      await persistSession(result);
      setStatus('ready');
    } catch (err) {
      const mapped = mapMwaError(err, 'auth');
      setError(mapped.message);
      setStatus('error');
      throw mapped;
    }
  }, [authToken, persistSession]);

  const clearSession = useCallback(async () => {
    const token = authToken ?? (await SecureStore.getItemAsync(AUTH_TOKEN_KEY));
    if (token) {
      try {
        await transact(async (w) => {
          await w.deauthorize({ auth_token: token });
        });
      } catch {
        // Best-effort deauthorize; still clear local session even if wallet app is unavailable.
      }
    }
    await Promise.all([
      SecureStore.deleteItemAsync(AUTH_TOKEN_KEY).catch(() => {}),
      SecureStore.deleteItemAsync(ADDRESS_KEY).catch(() => {}),
    ]);
    setAuthToken(null);
    setAddress(null);
    setHasLocalWallet(false);
    setError(null);
    setStatus('signedOut');
  }, [authToken]);

  const signAndSendTransaction = useCallback(
    async (tx: Transaction, connection: Connection) => {
      if (!address) {
        throw new WalletError('WALLET_UNAVAILABLE', 'Connect your wallet first.');
      }
      try {
        const savedToken = authToken ?? (await SecureStore.getItemAsync(AUTH_TOKEN_KEY));
        if (!tx.recentBlockhash) {
          const { blockhash } = await connection.getLatestBlockhash();
          tx.recentBlockhash = blockhash;
        }
        if (!tx.feePayer) {
          tx.feePayer = new PublicKey(address);
        }

        const signature = await transact(async (w) => {
          const auth = await authorizeSession(w, savedToken);
          await persistSession(auth);
          const [sig] = await w.signAndSendTransactions({ transactions: [tx] });
          return sig;
        });

        if (!signature) {
          throw new WalletError('TRANSACTION_FAILED', 'Wallet did not return a signature.');
        }
        return signature;
      } catch (err) {
        throw mapMwaError(err, 'tx');
      }
    },
    [address, authToken, persistSession],
  );

  const value = useMemo<WalletService>(
    () => ({
      kind: 'mwa',
      status,
      error,
      user: address ? { id: `demo:${address}`, name: 'Seeker wallet', email: null } : null,
      address,
      hasLocalWallet,
      openWallet,
      signOut: clearSession,
      reset: clearSession,
      getIdentityToken: async () => (address ? `demo:${address}` : null),
      signAndSendTransaction,
    }),
    [status, error, address, hasLocalWallet, openWallet, clearSession, signAndSendTransaction],
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}
