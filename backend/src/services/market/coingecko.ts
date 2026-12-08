import { z } from 'zod';
import { env } from '../../config/env.js';
import { HttpError } from '../../utils/errors.js';
import { toMainnetMint } from '../swap/jupiter.js';

export const COINGECKO_ATTRIBUTION = 'Price data by CoinGecko';

const PRICE_CACHE_TTL_MS = 20_000;
const GUARD_CACHE_TTL_MS = 60_000;
const REQUEST_TIMEOUT_MS = 4_000;
const MAINNET_USDC_ID = 'usd-coin';

export type InrPriceResult = {
  inrPerToken: number;
  usdPerToken: number | null;
  source: 'coingecko' | 'onchain';
  lastUpdatedAt: number | null;
};

export type TokenGuardResult = {
  gtScore: number | null;
  mintAuthority: boolean | null;
  freezeAuthority: boolean | null;
  isHoneypot: boolean | null;
  top10HolderPct: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
};

type CacheEntry<T> = { value: T; expiresAt: number };

const priceCache = new Map<string, CacheEntry<InrPriceResult>>();
const guardCache = new Map<string, CacheEntry<TokenGuardResult>>();

export function clearMarketCache(): void {
  priceCache.clear();
  guardCache.clear();
}

const SimpleTokenPriceSchema = z.record(
  z.string(),
  z.object({
    inr: z.number().optional(),
    usd: z.number().optional(),
    last_updated_at: z.number().optional(),
  }),
);

const SimpleCoinPriceSchema = z.record(
  z.string(),
  z.object({
    inr: z.number().optional(),
  }),
);

const OnchainTokenPriceSchema = z.object({
  data: z.object({
    attributes: z.object({
      token_prices: z.record(z.string(), z.union([z.string(), z.number()]).nullable().optional()),
    }),
  }),
});

const numericField = z
  .union([z.number(), z.string()])
  .nullable()
  .optional()
  .transform((v) => {
    if (v === null || v === undefined) return null;
    const n = typeof v === 'number' ? v : Number(v);
    return Number.isFinite(n) ? n : null;
  });

const booleanField = z
  .union([z.boolean(), z.string()])
  .nullable()
  .optional()
  .transform((v) => {
    if (typeof v === 'boolean') return v;
    if (typeof v === 'string') {
      const lower = v.trim().toLowerCase();
      if (lower === 'true' || lower === 'yes') return true;
      if (lower === 'false' || lower === 'no') return false;
    }
    return null;
  });

const OnchainTokenInfoSchema = z.object({
  data: z
    .object({
      attributes: z
        .object({
          gt_score: numericField,
          mint_authority: booleanField,
          freeze_authority: booleanField,
          is_honeypot: booleanField,
          holders: z
            .object({
              distribution_percentage: z
                .object({
                  top_10: numericField,
                })
                .optional(),
            })
            .nullable()
            .optional(),
        })
        .passthrough(),
    })
    .passthrough(),
});

const OnchainTokenPoolSchema = z.object({
  data: z
    .object({
      attributes: z
        .object({
          total_reserve_in_usd: numericField,
          reserve_in_usd: numericField,
          volume_usd: z
            .object({
              h24: numericField,
            })
            .nullable()
            .optional(),
        })
        .passthrough(),
    })
    .passthrough(),
});

function getConfig() {
  if (env.COINGECKO_PLAN === 'demo') {
    return {
      baseUrl: 'https://api.coingecko.com/api/v3',
      headerName: 'x-cg-demo-api-key',
    };
  }
  return {
    baseUrl: 'https://pro-api.coingecko.com/api/v3',
    headerName: 'x-cg-pro-api-key',
  };
}

async function cgFetchJson<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  const { baseUrl, headerName } = getConfig();
  const url = `${baseUrl}${path}`;

  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        accept: 'application/json',
        [headerName]: env.COINGECKO_API_KEY,
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    throw new HttpError(502, 'MARKET_UNAVAILABLE', 'CoinGecko request failed or timed out', err);
  }

  if (!res.ok) {
    throw new HttpError(502, 'MARKET_UNAVAILABLE', `CoinGecko returned status ${res.status}`);
  }

  const json = await res.json().catch(() => null);
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new HttpError(502, 'MARKET_UNAVAILABLE', 'Invalid CoinGecko response shape', parsed.error);
  }
  return parsed.data;
}

function findEntryByMint<T>(record: Record<string, T>, mint: string): T | undefined {
  if (mint in record) return record[mint];
  const lower = mint.toLowerCase();
  for (const [k, v] of Object.entries(record)) {
    if (k.toLowerCase() === lower) return v;
  }
  return undefined;
}

/**
 * Resolves a token's INR price from CoinGecko (with 20s in-memory cache).
 * Falls back to CoinGecko's Solana onchain USD price * USDC->INR when the mint
 * is not listed on /simple/token_price/solana.
 */
export async function getInrPrice(mint: string): Promise<InrPriceResult> {
  const mainnetMint = toMainnetMint(mint);
  const now = Date.now();
  const cached = priceCache.get(mainnetMint);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const simple = await cgFetchJson(
    `/simple/token_price/solana?contract_addresses=${encodeURIComponent(mainnetMint)}&vs_currencies=inr,usd&include_last_updated_at=true`,
    SimpleTokenPriceSchema,
  );

  const entry = findEntryByMint(simple, mainnetMint);
  if (entry && typeof entry.inr === 'number' && entry.inr > 0) {
    const value: InrPriceResult = {
      inrPerToken: entry.inr,
      usdPerToken: typeof entry.usd === 'number' ? entry.usd : null,
      source: 'coingecko',
      lastUpdatedAt: typeof entry.last_updated_at === 'number' ? entry.last_updated_at : null,
    };
    priceCache.set(mainnetMint, { value, expiresAt: now + PRICE_CACHE_TTL_MS });
    return value;
  }

  // Fallback for unlisted Solana tokens: onchain USD price × USDC→INR.
  const [onchain, usdcInrResp] = await Promise.all([
    cgFetchJson(
      `/onchain/simple/networks/solana/token_price/${encodeURIComponent(mainnetMint)}`,
      OnchainTokenPriceSchema,
    ),
    cgFetchJson(`/simple/price?ids=${MAINNET_USDC_ID}&vs_currencies=inr`, SimpleCoinPriceSchema),
  ]);

  const rawUsd = findEntryByMint(onchain.data.attributes.token_prices, mainnetMint);
  const usdPerToken = rawUsd === null || rawUsd === undefined ? NaN : Number(rawUsd);
  const usdcInr = usdcInrResp[MAINNET_USDC_ID]?.inr;

  if (!Number.isFinite(usdPerToken) || usdPerToken <= 0 || typeof usdcInr !== 'number' || usdcInr <= 0) {
    throw new HttpError(502, 'MARKET_UNAVAILABLE', `No CoinGecko price available for ${mainnetMint}`);
  }

  const value: InrPriceResult = {
    inrPerToken: usdPerToken * usdcInr,
    usdPerToken,
    source: 'onchain',
    lastUpdatedAt: null,
  };
  priceCache.set(mainnetMint, { value, expiresAt: now + PRICE_CACHE_TTL_MS });
  return value;
}

/**
 * Fetches onchain token safety & liquidity metadata from CoinGecko (with 60s cache).
 * Missing fields are returned as null and never fabricated.
 */
export async function getGuard(mint: string): Promise<TokenGuardResult> {
  const mainnetMint = toMainnetMint(mint);
  const now = Date.now();
  const cached = guardCache.get(mainnetMint);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const [info, tokenPool] = await Promise.all([
    cgFetchJson(`/onchain/networks/solana/tokens/${encodeURIComponent(mainnetMint)}/info`, OnchainTokenInfoSchema),
    cgFetchJson(
      `/onchain/networks/solana/tokens/${encodeURIComponent(mainnetMint)}?include=top_pools`,
      OnchainTokenPoolSchema,
    ),
  ]);

  const infoAttrs = info.data.attributes;
  const poolAttrs = tokenPool.data.attributes;

  const value: TokenGuardResult = {
    gtScore: infoAttrs.gt_score ?? null,
    mintAuthority: infoAttrs.mint_authority ?? null,
    freezeAuthority: infoAttrs.freeze_authority ?? null,
    isHoneypot: infoAttrs.is_honeypot ?? null,
    top10HolderPct: infoAttrs.holders?.distribution_percentage?.top_10 ?? null,
    liquidityUsd: poolAttrs.total_reserve_in_usd ?? poolAttrs.reserve_in_usd ?? null,
    volume24hUsd: poolAttrs.volume_usd?.h24 ?? null,
  };

  guardCache.set(mainnetMint, { value, expiresAt: now + GUARD_CACHE_TTL_MS });
  return value;
}

/** ₹ per 1 USDC from CoinGecko (the price of USD Coin in INR). Used as the primary rate for every quote. */
export async function getUsdcInrRate(): Promise<number> {
  const r = await cgFetchJson(`/simple/price?ids=${MAINNET_USDC_ID}&vs_currencies=inr`, SimpleCoinPriceSchema);
  const inr = r[MAINNET_USDC_ID]?.inr;
  if (typeof inr !== 'number' || !(inr > 0)) throw new HttpError(502, 'MARKET_UNAVAILABLE', 'No USDC/INR price from CoinGecko');
  return inr;
}
