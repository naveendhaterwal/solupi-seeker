/**
 * Devnet stand-ins for BONK, JUP and SKR (same list as backend/src/services/market/testTokens.ts).
 * They have no devnet market, so the backend prices each one as its mainnet token through CoinGecko,
 * and the app always labels them as test tokens.
 */
export type TestToken = { symbol: 'BONK' | 'JUP' | 'SKR'; label: string; mint: string; decimals: number };

export const TEST_TOKENS: readonly TestToken[] = [
  { symbol: 'BONK', label: 'devnet test token · priced as BONK', mint: 'BPLqL3prmo2UQ5ohnFFcyT1huzz5BXeqJYW76ESAWQb', decimals: 6 },
  { symbol: 'JUP', label: 'devnet test token · priced as JUP', mint: 'CUGuu48v5BiXe1SewzzUU7hy8DEss3peoCDMYDpx8TYN', decimals: 6 },
  { symbol: 'SKR', label: 'devnet test token · priced as SKR', mint: '5YwGDYxmdKmjBP8drY39oo9asWE1nRUfVKFdRHM6GcM9', decimals: 6 },
];

export const findTestToken = (mint: string) => TEST_TOKENS.find((t) => t.mint === mint);
