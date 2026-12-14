import { env } from '../../config/env.js';
import { getUsdcInrRate } from '../market/coingecko.js';

export type Quote = {
  inrAmount: number;
  feeInr: number;
  usdcAmount: number;
  /** ₹ per 1 USDC */
  exchangeRate: number;
  source: string;
};

export interface RateProvider {
  getRate(): Promise<{ rate: number; source: string }>;
}

class LiveRateProvider implements RateProvider {
  private cachedRate: number;
  private lastFetched: number = 0;
  private readonly CACHE_TTL_MS = 60_000; // 1 minute

  constructor(private readonly fallbackRate: number) {
    this.cachedRate = fallbackRate;
  }

  async getRate(): Promise<{ rate: number; source: string }> {
    const now = Date.now();
    if (this.cachedRate > 0 && now - this.lastFetched < this.CACHE_TTL_MS) {
      return { rate: this.cachedRate, source: 'live-cached' };
    }

    // 1. Primary: CoinGecko, ₹ per USDC (what the user actually pays in, not a generic USD rate)
    if (env.COINGECKO_API_KEY) {
      try {
        const parsed = await getUsdcInrRate();
        if (parsed > 50 && parsed < 200) {
          this.cachedRate = Math.round(parsed * 100) / 100;
          this.lastFetched = now;
          return { rate: this.cachedRate, source: 'coingecko' };
        }
      } catch {
        // fallback
      }
    }

    // 2. Fallback: Coinbase USD-INR
    try {
      const res = await fetch('https://api.coinbase.com/v2/prices/USD-INR/spot', { signal: AbortSignal.timeout(4000) });
      if (res.ok) {
        const data = (await res.json()) as { data?: { amount?: string } };
        const parsed = Number(data?.data?.amount);
        if (Number.isFinite(parsed) && parsed > 50 && parsed < 200) {
          this.cachedRate = Math.round(parsed * 100) / 100;
          this.lastFetched = now;
          return { rate: this.cachedRate, source: 'coinbase-live' };
        }
      }
    } catch {
      // fallback
    }

    // 3. Fallback: Frankfurter ECB rates
    try {
      const res = await fetch('https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR', { signal: AbortSignal.timeout(4000) });
      if (res.ok) {
        const data = (await res.json()) as { rates?: { INR?: number } };
        const parsed = data?.rates?.INR;
        if (typeof parsed === 'number' && parsed > 50 && parsed < 200) {
          this.cachedRate = Math.round(parsed * 100) / 100;
          this.lastFetched = now;
          return { rate: this.cachedRate, source: 'frankfurter-live' };
        }
      }
    } catch {
      // fallback
    }

    // 4. Fallback: Open Exchange Rates
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(4000) });
      if (res.ok) {
        const data = (await res.json()) as { rates?: { INR?: number } };
        const parsed = data?.rates?.INR;
        if (typeof parsed === 'number' && parsed > 50 && parsed < 200) {
          this.cachedRate = Math.round(parsed * 100) / 100;
          this.lastFetched = now;
          return { rate: this.cachedRate, source: 'er-api-live' };
        }
      }
    } catch {
      // fallback
    }

    return { rate: this.cachedRate || this.fallbackRate, source: 'fallback' };
  }
}

const provider: RateProvider = new LiveRateProvider(env.USDC_INR_RATE);

export async function getLiveExchangeRate(): Promise<{ rate: number; source: string }> {
  return provider.getRate();
}

/**
 * Calculates the SolUPI fee in rupees:
 * feeInr = max(round(inrAmount × 0.005, 2), 1.00)
 */
export function calculateFeeInr(inrAmount: number): number {
  return Math.max(Math.round(inrAmount * 0.005 * 100) / 100, 1.0);
}

/**
 * Prices an INR amount in USDC, including the SolUPI fee (0.5%, min ₹1.00).
 * USDC charged = (inrAmount + feeInr) / rate, rounded up to the cent.
 */
export async function quoteInr(inrAmount: number, opts: { waiveFee?: boolean } = {}): Promise<Quote> {
  const { rate, source } = await provider.getRate();
  // Seeker perk (SKR, or a Genesis Token holder paying with a swapped token): no SolUPI fee at all.
  const feeInr = opts.waiveFee ? 0 : calculateFeeInr(inrAmount);
  const totalInr = inrAmount + feeInr;
  const paise = Math.round(totalInr * 100);
  const cents = Math.ceil(paise / rate - 1e-9);
  return {
    inrAmount: Math.round(inrAmount * 100) / 100,
    feeInr,
    usdcAmount: cents / 100,
    exchangeRate: rate,
    source,
  };
}
