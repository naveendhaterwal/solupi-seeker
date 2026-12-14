import { api } from './client';

export type SwapQuoteRequest = {
  wallet: string;
  inputMint: string;
  outputMint: string;
  amount: string;
};

export type SwapQuoteResponse = {
  quoteId: string;
  inAmount: string;
  outAmount: string;
  feeAmount: string;
  price: number;
  priceImpactPct: number;
  networkFeeLamports: number;
  accountSetupLamports: number;
  expiresAt: number;
  txBase64: string;
};

export type TokenPriceInfo = {
  usdPrice: number;
  inrPrice: number;
  change24h: number;
};

export type PricesResponse = Record<string, TokenPriceInfo | null>;

export const getSwapQuote = (input: SwapQuoteRequest) =>
  api<SwapQuoteResponse>('POST', '/swap/quote', input);

export const getTokenPrices = (mints: string[]) =>
  api<PricesResponse>('GET', `/prices?mints=${encodeURIComponent(mints.join(','))}`);

export type SwapRecord = {
  signature: string;
  at: number | null;
  direction: 'SOL_TO_USDC' | 'USDC_TO_SOL';
  solAmount: number;
  usdcAmount: number;
};

/** This wallet's devnet desk swaps, read by the backend from Solana. */
export const getSwapHistory = (wallet: string) =>
  api<{ swaps: SwapRecord[] }>('GET', `/swap/history?wallet=${encodeURIComponent(wallet)}`).then((r) => r.swaps);
