import { api } from './client';

export type GuardLevel = 'green' | 'amber' | 'red' | 'unknown';

/** Spend Guard: CoinGecko's token facts plus the backend's verdict (backend/src/services/market/guardRules.ts). */
export type GuardResult = {
  level: GuardLevel;
  reasons: string[];
  gtScore?: number | null;
  liquidityUsd?: number | null;
  top10HolderPct?: number | null;
  mintAuthority?: boolean | null;
  freezeAuthority?: boolean | null;
  isHoneypot?: boolean | null;
  attribution: string;
};

/** `usd` is what the payment is worth, for the "enough liquidity" rule. */
export const getGuard = (mint: string, usd: number) =>
  api<GuardResult>('GET', `/market/guard?mint=${encodeURIComponent(mint)}&usd=${usd.toFixed(2)}`);

/** Whether a wallet holds a Seeker Genesis Token (checked on mainnet by the backend). */
export const getSgt = (address: string) => api<{ hasSgt: boolean }>('GET', `/seeker/sgt?address=${encodeURIComponent(address)}`);
/** hasSgt / skrName are null when the server couldn't read them (unknown, not "no"). */
export type SeekerProfile = { hasSgt: boolean | null; skrName: string | null };
export const getSeekerProfile = (address: string) => api<SeekerProfile>('GET', `/seeker/profile?address=${encodeURIComponent(address)}`);
