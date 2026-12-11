import { DEVNET_USDC_MINT, SOL_MINT } from './mints';
import type { TokenInfo } from './tokens';
import { findTestToken } from './testTokens';

/**
 * What the Pay screen can charge, in the same keys Confirm and the API use:
 * 'SOL', 'USDC', or a devnet test-token mint (BONK, JUP, SKR stand-ins).
 * Other SPL tokens in the wallet (mainnet mints on devnet) have no desk route, so they are left out.
 */
export type PayToken = {
  key: string;
  symbol: string;
  token: TokenInfo;
};

export function payKeyFor(t: TokenInfo): string | null {
  if (t.mint === SOL_MINT) return 'SOL';
  if (t.mint === DEVNET_USDC_MINT) return 'USDC';
  return findTestToken(t.mint) ? t.mint : null;
}

export function payableTokens(tokens: TokenInfo[]): PayToken[] {
  return tokens.flatMap((t) => {
    const key = payKeyFor(t);
    return key ? [{ key, symbol: t.symbol, token: t }] : [];
  });
}

/**
 * The token the Pay screen starts on: the one worth the most in rupees, so a new user who got
 * test funds is never parked on a token they don't hold. SOL when nothing is held (it pays the fees).
 */
export function defaultPayKey(options: PayToken[]): string {
  const held = options.filter((o) => o.token.amount > 0 && (o.token.inrValue ?? 0) > 0);
  if (held.length === 0) return 'SOL';
  return held.reduce((best, o) => ((o.token.inrValue ?? 0) > (best.token.inrValue ?? 0) ? o : best)).key;
}

/**
 * Estimate of how much of a non-USDC token a payment costs, mirroring the backend desk:
 * the USDC owed (rounded up to the cent) → token at its live ₹ price, plus the 0.5% swap fee
 * (none for SKR, the Seeker token, or for a Seeker owner: `feeFree`), rounded up. Confirm shows the
 * locked server quote; this is the "≈" line.
 */
export function estimateTokensOwed(usdcOwed: number, inrPerUsdc: number, inrPerToken: number, symbol: string, feeFree = false): number {
  if (!(usdcOwed > 0 && inrPerUsdc > 0 && inrPerToken > 0)) return 0;
  const fee = symbol === 'SKR' || feeFree ? 1 : 1.005;
  const raw = ((usdcOwed * inrPerUsdc) / inrPerToken) * fee;
  // 4 significant decimals for SOL-sized prices, whole units for meme-sized ones.
  const step = inrPerToken >= 100 ? 1e4 : inrPerToken >= 1 ? 1e2 : 1;
  return Math.ceil(raw * step) / step;
}
