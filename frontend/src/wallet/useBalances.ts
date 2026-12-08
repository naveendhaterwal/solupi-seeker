import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { getChainConfig, type ChainConfig } from '@/api/payments';
import { getBalances, type Balances } from './solana';
import { useWallet } from './WalletContext';

let configPromise: Promise<ChainConfig> | null = null;
/** Mint, decimals and rate come from the backend so app and verifier always agree. */
export function loadChainConfig(force = false) {
  if (force) configPromise = null;
  configPromise ??= getChainConfig().catch((err) => {
    configPromise = null;
    throw err;
  });
  return configPromise;
}

const REFRESH_MS = 20_000;

export type BalanceState = {
  balances: Balances | null;
  config: ChainConfig | null;
  loaded: boolean;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
};

/** Live USDC (configured mint) + SOL balances of the signed-in wallet. */
export function useBalancesSource(): BalanceState {
  const { address, status } = useWallet();
  // Keyed by address so a sign-out or wallet switch never shows the previous wallet's money.
  const [loaded, setLoaded] = useState<{ address: string; balances: Balances } | null>(null);
  const [config, setConfig] = useState<ChainConfig | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!address) return;
    try {
      const cfg = await loadChainConfig(true);
      setConfig(cfg);
      setLoaded({ address, balances: await getBalances(address, cfg.usdcMint, cfg.usdcDecimals) });
      setError(null);
    } catch {
      setError('We couldn’t load your balance.');
    }
  }, [address]);

  useEffect(() => {
    if (status !== 'ready') return;
    // First load from a callback, like the interval and app-foreground refreshes.
    const first = setTimeout(refresh, 0);
    const timer = setInterval(refresh, REFRESH_MS);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      sub.remove();
    };
  }, [status, refresh]);

  const isLoaded = status === 'ready' && loaded?.address === address;
  const balances = isLoaded ? loaded.balances : null;
  return { balances, config, loaded: isLoaded, loading: status === 'ready' && !balances && !error, error, refresh };
}
