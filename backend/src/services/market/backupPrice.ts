import { z } from 'zod';
import { toMainnetMint } from '../swap/jupiter.js';
import { log } from '../../utils/logger.js';

/**
 * Backup USD price for paying with a token, used only when CoinGecko can't answer, so a CoinGecko
 * outage doesn't stop JUP/BONK/SKR payments. Order: CoinGecko (caller) → last good price, if under
 * STALE_MAX_MS old → DexScreener (keyless; deepest-liquidity pair for the mint).
 *
 * Only the payment desk uses this. Market screens still show CoinGecko data only, with its attribution.
 */
const STALE_MAX_MS = 10 * 60_000;
const TIMEOUT_MS = 4_000;

const lastGood = new Map<string, { usd: number; at: number }>();

export function rememberUsdPrice(mint: string, usd: number) {
  if (usd > 0 && Number.isFinite(usd)) lastGood.set(toMainnetMint(mint), { usd, at: Date.now() });
}

/** For tests. */
export function clearBackupPrices() {
  lastGood.clear();
}

const PairsSchema = z.array(
  z.object({
    baseToken: z.object({ address: z.string() }),
    priceUsd: z.string().optional(),
    liquidity: z.object({ usd: z.number().optional() }).partial().optional(),
  }).passthrough(),
);

/** Returns a backup USD price, or null when there is none worth trusting. */
export async function backupUsdPrice(mint: string): Promise<{ usd: number; source: 'last-good' | 'dexscreener' } | null> {
  const mainnetMint = toMainnetMint(mint);
  const cached = lastGood.get(mainnetMint);
  if (cached && Date.now() - cached.at < STALE_MAX_MS) return { usd: cached.usd, source: 'last-good' };

  try {
    const res = await globalThis.fetch(`https://api.dexscreener.com/tokens/v1/solana/${encodeURIComponent(mainnetMint)}`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const parsed = PairsSchema.safeParse(await res.json());
    if (!parsed.success) return null;
    // Only pairs where this mint is the base token (priceUsd is the base token's price), deepest first.
    const best = parsed.data
      .filter((p) => p.baseToken.address === mainnetMint && Number(p.priceUsd) > 0)
      .sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0))[0];
    if (!best) return null;
    const usd = Number(best.priceUsd);
    log.warn('QUOTE', `CoinGecko unavailable, priced ${mainnetMint.slice(0, 6)} from DexScreener`);
    return { usd, source: 'dexscreener' };
  } catch {
    return null;
  }
}
