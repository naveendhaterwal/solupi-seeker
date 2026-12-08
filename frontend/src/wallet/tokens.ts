import { type ImageSourcePropType } from 'react-native';
import { PublicKey } from '@solana/web3.js';
import { connection, TOKEN_PROGRAM_ID } from './solana';
import { getTokenPrices, type TokenPriceInfo } from '@/api/swap';
import { tokenLogos } from '@/theme';
import { TEST_TOKENS } from './testTokens';

export const DEVNET_USDC_MINT = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU';
export const MAINNET_USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const SOL_MINT = 'So11111111111111111111111111111111111111112';

export type TokenInfo = {
  mint: string;
  symbol: string;
  name: string;
  /** null: no logo asset; show the symbol's initials instead. */
  logo: ImageSourcePropType | null;
  decimals: number;
  amount: number;
  /** Set for devnet test tokens: "devnet test token · priced as BONK". */
  testLabel?: string;
  baseUnits: bigint;
  usdPrice?: number;
  inrPrice?: number;
  inrValue?: number;
  change24h?: number | null;
};

const TEST_LOGOS: Record<string, ImageSourcePropType | null> = { BONK: tokenLogos.bonk, JUP: tokenLogos.jup, SKR: null };

export const KNOWN_TOKENS: Record<string, { symbol: string; name: string; logo: ImageSourcePropType | null; decimals: number; testLabel?: string }> = {
  [SOL_MINT]: { symbol: 'SOL', name: 'Solana', logo: tokenLogos.sol, decimals: 9 },
  [DEVNET_USDC_MINT]: { symbol: 'USDC', name: 'USD Coin', logo: tokenLogos.usdc, decimals: 6 },
  [MAINNET_USDC_MINT]: { symbol: 'USDC', name: 'USD Coin', logo: tokenLogos.usdc, decimals: 6 },
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: { symbol: 'USDT', name: 'Tether USD', logo: tokenLogos.usdt, decimals: 6 },
  JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN: { symbol: 'JUP', name: 'Jupiter', logo: tokenLogos.jup, decimals: 6 },
  DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263: { symbol: 'BONK', name: 'Bonk', logo: tokenLogos.bonk, decimals: 5 },
  ...Object.fromEntries(
    TEST_TOKENS.map((t) => [t.mint, { symbol: t.symbol, name: `${t.symbol} (test)`, logo: TEST_LOGOS[t.symbol] ?? null, decimals: t.decimals, testLabel: t.label }]),
  ),
};

/**
 * Loads all token holdings for the given wallet address:
 * - Native SOL
 * - SPL token accounts from Solana connection
 * - Enriches with prices from /api/prices
 */
export async function loadWalletTokens(ownerAddress: string): Promise<{
  tokens: TokenInfo[];
  totalInr: number;
  todayInrChange: number;
  todayPctChange: number;
}> {
  if (!ownerAddress) {
    return { tokens: [], totalInr: 0, todayInrChange: 0, todayPctChange: 0 };
  }

  const ownerPubkey = new PublicKey(ownerAddress);

  // No catch here: a failed RPC call must surface as an error, never as a confident "0 balance".
  const [lamports, splAccounts] = await Promise.all([
    connection.getBalance(ownerPubkey),
    connection.getParsedTokenAccountsByOwner(ownerPubkey, { programId: TOKEN_PROGRAM_ID }),
  ]);

  const tokenMap = new Map<string, { mint: string; baseUnits: bigint; decimals: number }>();

  // Add native SOL
  tokenMap.set(SOL_MINT, {
    mint: SOL_MINT,
    baseUnits: BigInt(lamports),
    decimals: 9,
  });

  // Always track devnet USDC even if balance is 0
  tokenMap.set(DEVNET_USDC_MINT, {
    mint: DEVNET_USDC_MINT,
    baseUnits: 0n,
    decimals: 6,
  });

  for (const acc of splAccounts.value) {
    const info = acc.account.data.parsed.info;
    const mint = info.mint as string;
    const amountStr = info.tokenAmount.amount as string;
    const decimals = Number(info.tokenAmount.decimals);
    const existing = tokenMap.get(mint);
    const newBase = (existing?.baseUnits ?? 0n) + BigInt(amountStr);
    tokenMap.set(mint, { mint, baseUnits: newBase, decimals });
  }

  const mintsToFetch = Array.from(tokenMap.keys());
  let priceData: Record<string, TokenPriceInfo | null> = {};
  try {
    priceData = await getTokenPrices(mintsToFetch);
  } catch {
    // If prices endpoint fails, show tokens with amount and "—"
    priceData = {};
  }

  const tokens: TokenInfo[] = [];
  let totalInr = 0;
  let totalDeltaInr = 0;

  for (const [mint, item] of tokenMap.entries()) {
    const known = KNOWN_TOKENS[mint];
    const symbol = known?.symbol ?? mint.slice(0, 4).toUpperCase();
    const name = known?.name ?? `Token ${mint.slice(0, 4)}...`;
    const logo = known ? known.logo : null;
    const decimals = known?.decimals ?? item.decimals;
    const amount = Number(item.baseUnits) / 10 ** decimals;

    const priceInfo = priceData[mint] ?? priceData[symbol] ?? null;

    let inrValue: number | undefined;
    if (priceInfo && typeof priceInfo.inrPrice === 'number') {
      inrValue = Math.round(amount * priceInfo.inrPrice * 100) / 100;
      totalInr += inrValue;
      if (priceInfo.change24h != null) {
        // change24h is percentage, e.g. 2.1
        const delta = inrValue * (priceInfo.change24h / 100);
        totalDeltaInr += delta;
      }
    }

    tokens.push({
      mint,
      symbol,
      name,
      logo,
      decimals,
      amount,
      baseUnits: item.baseUnits,
      usdPrice: priceInfo?.usdPrice,
      inrPrice: priceInfo?.inrPrice,
      inrValue,
      change24h: priceInfo?.change24h,
      testLabel: known?.testLabel,
    });
  }

  // Sort: SOL first, then USDC, then by INR value descending
  tokens.sort((a, b) => {
    if (a.mint === SOL_MINT) return -1;
    if (b.mint === SOL_MINT) return 1;
    if (a.mint === DEVNET_USDC_MINT) return -1;
    if (b.mint === DEVNET_USDC_MINT) return 1;
    return (b.inrValue ?? 0) - (a.inrValue ?? 0);
  });

  const previousTotal = totalInr - totalDeltaInr;
  const todayPctChange = previousTotal > 0 ? Math.round((totalDeltaInr / previousTotal) * 1000) / 10 : 0;

  return {
    tokens,
    totalInr: Math.round(totalInr * 100) / 100,
    todayInrChange: Math.round(totalDeltaInr * 100) / 100,
    todayPctChange,
  };
}
