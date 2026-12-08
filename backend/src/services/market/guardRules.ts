import type { TokenGuardResult } from './coingecko.js';
import { MAINNET_USDC_MINT, SOL_MINT } from '../swap/jupiter.js';

/** Spend Guard thresholds. One place, so a reviewer can read every rule's number at a glance. */
export const GUARD_RULES = {
  minLiquidityMultiple: 10, // pool liquidity (USD) must be ≥ 10× the payment (USD)
  redGtScoreBelow: 20,
  amberGtScoreBelow: 50,
  amberTop10HolderPct: 50,
} as const;

export type GuardLevel = 'green' | 'amber' | 'red' | 'unknown';
export type GuardVerdict = { level: GuardLevel; reasons: string[] };

/**
 * Well-known tokens that are always green. USDC's issuer can freeze accounts by design
 * (a regulated stablecoin), and SOL is the native asset, so the generic rules would mislabel them.
 * Keyed by MAINNET mint: devnet mints are mapped to mainnet before judging.
 */
const ALWAYS_GREEN = new Set([MAINNET_USDC_MINT, SOL_MINT]);

export const isAlwaysGreen = (mainnetMint: string) => ALWAYS_GREEN.has(mainnetMint);

/**
 * Pure verdict over CoinGecko's token data. Order matters: any red reason wins, then amber.
 * `paymentUsd` is what this payment is worth, for the liquidity check.
 */
export function judge(guard: TokenGuardResult | null, paymentUsd: number, mainnetMint?: string): GuardVerdict {
  if (mainnetMint && ALWAYS_GREEN.has(mainnetMint)) return { level: 'green', reasons: [] };

  const noData =
    !guard ||
    (guard.gtScore === null &&
      guard.isHoneypot === null &&
      guard.liquidityUsd === null &&
      guard.mintAuthority === null &&
      guard.freezeAuthority === null &&
      guard.top10HolderPct === null);
  if (noData) return { level: 'unknown', reasons: ['No safety data. Pay with care.'] };

  const red: string[] = [];
  if (guard.isHoneypot === true) red.push('This token can be bought but not sold.');
  if (guard.liquidityUsd !== null && guard.liquidityUsd < GUARD_RULES.minLiquidityMultiple * paymentUsd) {
    red.push('Too little trading to swap this amount safely.');
  }
  if (guard.gtScore !== null && guard.gtScore < GUARD_RULES.redGtScoreBelow) red.push('CoinGecko rates this token as very risky.');
  if (red.length > 0) return { level: 'red', reasons: red };

  const amber: string[] = [];
  if (guard.mintAuthority === true) amber.push('The issuer can create more of this token.');
  // Only tokens outside the allow-list reach here, so "set" means "set and not a verified issuer".
  if (guard.freezeAuthority === true) amber.push('The issuer can freeze this token.');
  if (guard.top10HolderPct !== null && guard.top10HolderPct > GUARD_RULES.amberTop10HolderPct) {
    amber.push('A few wallets hold most of the supply.');
  }
  if (guard.gtScore !== null && guard.gtScore < GUARD_RULES.amberGtScoreBelow) amber.push('CoinGecko gives this token a low score.');
  if (amber.length > 0) return { level: 'amber', reasons: amber };

  return { level: 'green', reasons: [] };
}
