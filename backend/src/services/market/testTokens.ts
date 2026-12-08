/**
 * Devnet stand-ins for real Solana tokens. They have no market on devnet, so each one is
 * priced as its mainnet token through CoinGecko and always labelled as a test token in the app.
 * Mints were created by scripts/create-test-tokens.ts; mint authority is the faucet wallet.
 */
export type TestToken = {
  symbol: 'BONK' | 'JUP' | 'SKR';
  label: string;
  devnetMint: string;
  mainnetMint: string;
  decimals: number;
  /** Whole tokens one faucet drop mints (about ₹500 to ₹1,000 worth at December 2026 prices). */
  faucetAmount: number;
};

export const TEST_TOKENS: readonly TestToken[] = [
  {
    symbol: 'BONK',
    label: 'devnet test token · priced as BONK',
    devnetMint: 'BPLqL3prmo2UQ5ohnFFcyT1huzz5BXeqJYW76ESAWQb',
    mainnetMint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    decimals: 6,
    faucetAmount: 5_000_000,
  },
  {
    symbol: 'JUP',
    label: 'devnet test token · priced as JUP',
    devnetMint: 'CUGuu48v5BiXe1SewzzUU7hy8DEss3peoCDMYDpx8TYN',
    mainnetMint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    decimals: 6,
    faucetAmount: 50,
  },
  {
    symbol: 'SKR',
    label: 'devnet test token · priced as SKR',
    devnetMint: '5YwGDYxmdKmjBP8drY39oo9asWE1nRUfVKFdRHM6GcM9',
    mainnetMint: 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3',
    decimals: 6,
    faucetAmount: 1_000,
  },
];

export function findTestToken(mint: string): TestToken | undefined {
  return TEST_TOKENS.find((t) => t.devnetMint === mint || t.symbol === mint);
}
