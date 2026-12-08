import { z } from 'zod';
import { HttpError } from '../../utils/errors.js';
import { TEST_TOKENS } from '../market/testTokens.js';

export const DEVNET_USDC_MINT = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU';
export const MAINNET_USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const SOL_MINT = 'So11111111111111111111111111111111111111112';

/** Devnet -> Mainnet mint map for quoting/pricing against Jupiter */
export const MINT_MAP: Record<string, string> = {
  [DEVNET_USDC_MINT]: MAINNET_USDC_MINT,
  USDC: MAINNET_USDC_MINT,
  SOL: SOL_MINT,
  // Devnet test tokens are priced as their mainnet tokens.
  ...Object.fromEntries(TEST_TOKENS.map((t) => [t.devnetMint, t.mainnetMint])),
};

export function toMainnetMint(mint: string): string {
  return MINT_MAP[mint] ?? mint;
}

export const JupiterQuoteResponseSchema = z.object({
  inputMint: z.string(),
  inAmount: z.string(),
  outputMint: z.string(),
  outAmount: z.string(),
  otherAmountThreshold: z.string().optional(),
  swapMode: z.string().optional(),
  slippageBps: z.number().optional(),
  priceImpactPct: z
    .union([z.string(), z.number()])
    .transform((val) => {
      if (typeof val === 'number') return val;
      const parsed = parseFloat(val);
      return Number.isFinite(parsed) ? parsed : 0;
    })
    .optional(),
  swapUsdValue: z.string().optional(),
});

export type JupiterQuoteResponse = z.infer<typeof JupiterQuoteResponseSchema>;

export const JupiterPriceEntrySchema = z.object({
  usdPrice: z.number(),
  decimals: z.number().optional(),
  priceChange24h: z.number().nullable().optional(),
});

export const JupiterPriceResponseSchema = z.record(z.string(), JupiterPriceEntrySchema.nullable().optional());

export type JupiterPriceResponse = z.infer<typeof JupiterPriceResponseSchema>;

export type TokenPrice = {
  usdPrice: number;
  priceChange24h: number | null;
};

interface CachedPrice extends TokenPrice {
  cachedAt: number;
}

const priceCache = new Map<string, CachedPrice>();
const PRICE_CACHE_TTL_MS = 30_000;

/** Clears price cache (useful for tests) */
export function clearPriceCache(): void {
  priceCache.clear();
}

/** Fetches a Jupiter quote with a 4s timeout and zod validation */
export async function getQuote(
  inMint: string,
  outMint: string,
  amountBase: string | number | bigint,
  swapMode: 'ExactIn' | 'ExactOut' = 'ExactIn',
): Promise<JupiterQuoteResponse> {
  const mappedIn = toMainnetMint(inMint);
  const mappedOut = toMainnetMint(outMint);
  const amountStr = amountBase.toString();

  const url = `https://lite-api.jup.ag/swap/v1/quote?inputMint=${encodeURIComponent(mappedIn)}&outputMint=${encodeURIComponent(mappedOut)}&amount=${encodeURIComponent(amountStr)}&slippageBps=50&swapMode=${swapMode}`;

  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(4000) });
  } catch (err) {
    throw new HttpError(502, 'PRICE_UNAVAILABLE', 'Jupiter quote request failed or timed out', err);
  }

  if (!res.ok) {
    throw new HttpError(502, 'PRICE_UNAVAILABLE', `Jupiter quote returned status ${res.status}`);
  }

  const json = await res.json().catch(() => null);
  const parsed = JupiterQuoteResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new HttpError(502, 'PRICE_UNAVAILABLE', 'Invalid Jupiter quote response shape', parsed.error);
  }

  return parsed.data;
}

/** Fetches token prices from Jupiter Price API v3 with 30s in-memory caching */
export async function getPrices(mints: string[]): Promise<Map<string, TokenPrice | null>> {
  const now = Date.now();
  const result = new Map<string, TokenPrice | null>();
  const missingMints: string[] = [];

  for (const m of mints) {
    const cached = priceCache.get(m);
    if (cached && now - cached.cachedAt < PRICE_CACHE_TTL_MS) {
      result.set(m, { usdPrice: cached.usdPrice, priceChange24h: cached.priceChange24h });
    } else {
      missingMints.push(m);
    }
  }

  if (missingMints.length > 0) {
    const mainnetIds = Array.from(new Set(missingMints.map(toMainnetMint)));
    const url = `https://lite-api.jup.ag/price/v3?ids=${encodeURIComponent(mainnetIds.join(','))}`;

    let res: Response;
    try {
      res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    } catch (err) {
      throw new HttpError(502, 'PRICE_UNAVAILABLE', 'Jupiter price request failed or timed out', err);
    }

    if (!res.ok) {
      throw new HttpError(502, 'PRICE_UNAVAILABLE', `Jupiter price returned status ${res.status}`);
    }

    const json = await res.json().catch(() => null);
    const parsed = JupiterPriceResponseSchema.safeParse(json);
    if (!parsed.success) {
      throw new HttpError(502, 'PRICE_UNAVAILABLE', 'Invalid Jupiter price response shape', parsed.error);
    }

    const priceMap = parsed.data;

    // Cache the fetched prices
    for (const [id, data] of Object.entries(priceMap)) {
      if (data && typeof data.usdPrice === 'number') {
        const item: CachedPrice = {
          usdPrice: data.usdPrice,
          priceChange24h: data.priceChange24h ?? null,
          cachedAt: now,
        };
        priceCache.set(id, item);

        // Alias devnet mints and symbols
        if (id === MAINNET_USDC_MINT) {
          priceCache.set(DEVNET_USDC_MINT, item);
          priceCache.set('USDC', item);
        } else if (id === SOL_MINT) {
          priceCache.set('SOL', item);
        }
      }
    }

    // Now resolve missing mints
    for (const m of missingMints) {
      const mapped = toMainnetMint(m);
      const cached = priceCache.get(m) ?? priceCache.get(mapped);
      if (cached && now - cached.cachedAt < PRICE_CACHE_TTL_MS) {
        result.set(m, { usdPrice: cached.usdPrice, priceChange24h: cached.priceChange24h });
      } else {
        result.set(m, null);
      }
    }
  }

  return result;
}
