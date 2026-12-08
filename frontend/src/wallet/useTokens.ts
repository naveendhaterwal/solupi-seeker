import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useWallet } from './WalletContext';
import { loadWalletTokens, type TokenInfo } from './tokens';

const REFRESH_MS = 25_000;

export type TokensState = {
  tokens: TokenInfo[];
  totalInr: number;
  todayInrChange: number;
  todayPctChange: number;
  loaded: boolean;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
};

export function useTokens(): TokensState {
  const { address, status } = useWallet();
  const [data, setData] = useState<{
    tokens: TokenInfo[];
    totalInr: number;
    todayInrChange: number;
    todayPctChange: number;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!address || status !== 'ready') return;
    setLoading(true);
    try {
      const res = await loadWalletTokens(address);
      setData(res);
      setError(null);
    } catch (err) {
      console.warn('[Wallet] Token balances failed to load:', (err as Error)?.message ?? String(err));
      setError('Could not load tokens');
    } finally {
      setLoading(false);
    }
  }, [address, status]);

  useEffect(() => {
    if (status !== 'ready' || !address) return;
    const first = setTimeout(refresh, 0);
    const timer = setInterval(refresh, REFRESH_MS);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      sub.remove();
    };
  }, [status, address, refresh]);

  return {
    tokens: data?.tokens ?? [],
    totalInr: data?.totalInr ?? 0,
    todayInrChange: data?.todayInrChange ?? 0,
    todayPctChange: data?.todayPctChange ?? 0,
    loaded: data !== null,
    loading,
    error,
    refresh,
  };
}
