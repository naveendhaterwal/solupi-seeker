import { useCallback, useEffect, useSyncExternalStore } from 'react';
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

type Data = Awaited<ReturnType<typeof loadWalletTokens>>;
type Snapshot = { address: string | null; data: Data | null; loading: boolean; error: string | null };

/**
 * One token store for the whole app. Each screen used to keep its own copy, so a swap
 * refreshed only the Swap tab and Wallet showed old numbers until its own timer fired.
 * Now a refresh anywhere updates every screen, and old data stays on screen while it loads.
 */
let snap: Snapshot = { address: null, data: null, loading: false, error: null };
const listeners = new Set<() => void>();
let inFlight: Promise<void> | null = null;

function set(next: Partial<Snapshot>) {
  snap = { ...snap, ...next };
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

function load(address: string): Promise<void> {
  if (snap.address !== address) set({ address, data: null, error: null });
  if (inFlight) return inFlight;
  set({ loading: true });
  inFlight = loadWalletTokens(address)
    .then((data) => {
      if (snap.address === address) set({ data, error: null });
    })
    .catch((err) => {
      console.warn('[Wallet] Token balances failed to load:', (err as Error)?.message ?? String(err));
      if (snap.address === address) set({ error: 'Could not load tokens' });
    })
    .finally(() => {
      inFlight = null;
      set({ loading: false });
    });
  return inFlight;
}

/** Refresh now and again a few seconds later: RPC nodes can lag a just-confirmed transaction. */
export function refreshTokensSoon(address: string | null) {
  if (!address) return;
  void load(address);
  setTimeout(() => void load(address), 4_000);
  setTimeout(() => void load(address), 12_000);
}

export function useTokens(): TokensState {
  const { address, status } = useWallet();
  const s = useSyncExternalStore(subscribe, () => snap);
  const ready = status === 'ready' && !!address;

  const refresh = useCallback(async () => {
    if (ready && address) await load(address);
  }, [ready, address]);

  useEffect(() => {
    if (!ready) return;
    const first = setTimeout(refresh, 0);
    const timer = setInterval(refresh, REFRESH_MS);
    const sub = AppState.addEventListener('change', (st) => st === 'active' && refresh());
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      sub.remove();
    };
  }, [ready, refresh]);

  const data = s.address === address ? s.data : null;
  return {
    tokens: data?.tokens ?? [],
    totalInr: data?.totalInr ?? 0,
    todayInrChange: data?.todayInrChange ?? 0,
    todayPctChange: data?.todayPctChange ?? 0,
    loaded: data !== null,
    loading: s.loading,
    error: s.error,
    refresh,
  };
}
