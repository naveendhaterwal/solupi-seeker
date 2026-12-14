import { PublicKey, type ParsedTransactionWithMeta } from '@solana/web3.js';
import { solanaConnection } from '../solana/rpcPool.js';
import { getDeskKeypair } from './desk.js';
import { DEVNET_USDC_MINT } from './jupiter.js';

export type SwapRecord = {
  signature: string;
  /** Unix ms, from the block time. */
  at: number | null;
  direction: 'SOL_TO_USDC' | 'USDC_TO_SOL';
  solAmount: number;
  usdcAmount: number;
};

/**
 * A wallet's desk swaps, read from Solana rather than our database: the chain is
 * the record, so history is the same on every phone and nothing needs a migration.
 *
 * A transaction is a swap when the desk signed it and the wallet's SOL and USDC moved
 * in opposite directions. UPI payments also involve the desk, but there the wallet's
 * USDC never changes (USDC goes desk → treasury), so they are not counted twice.
 */
export function swapFromTransaction(tx: ParsedTransactionWithMeta, wallet: string, desk: string, signature: string): SwapRecord | null {
  if (!tx.meta || tx.meta.err) return null;
  const keys = tx.transaction.message.accountKeys.map((k) => k.pubkey.toBase58());
  const walletIdx = keys.indexOf(wallet);
  if (walletIdx < 0 || !keys.includes(desk)) return null;

  const usdcOf = (balances: typeof tx.meta.preTokenBalances) =>
    (balances ?? [])
      .filter((b) => b.owner === wallet && b.mint === DEVNET_USDC_MINT)
      .reduce((sum, b) => sum + Number(b.uiTokenAmount.amount), 0);
  const usdcDelta = (usdcOf(tx.meta.postTokenBalances) - usdcOf(tx.meta.preTokenBalances)) / 1e6;
  if (usdcDelta === 0) return null;

  // The wallet pays the network fee; add it back so only the swapped SOL counts.
  const fee = walletIdx === 0 ? tx.meta.fee : 0;
  const solDelta = ((tx.meta.postBalances[walletIdx] ?? 0) - (tx.meta.preBalances[walletIdx] ?? 0) + fee) / 1e9;
  if (Math.sign(solDelta) === Math.sign(usdcDelta) || solDelta === 0) return null;

  return {
    signature,
    at: tx.blockTime ? tx.blockTime * 1000 : null,
    direction: usdcDelta > 0 ? 'SOL_TO_USDC' : 'USDC_TO_SOL',
    solAmount: Math.abs(solDelta),
    usdcAmount: Math.abs(usdcDelta),
  };
}

/** Confirmed transactions never change, so a parsed result is cached for the life of the instance. */
const txCache = new Map<string, SwapRecord | null>();
const CONCURRENCY = 5;

export async function swapHistory(wallet: string, limit = 20): Promise<SwapRecord[]> {
  const conn = solanaConnection('confirmed');
  const desk = getDeskKeypair().publicKey.toBase58();
  const sigs = (await conn.getSignaturesForAddress(new PublicKey(wallet), { limit })).filter((s) => !s.err);

  // One request per transaction, a few at a time. Not getParsedTransactions: that sends a
  // JSON-RPC batch, which some providers (Helius free tier) refuse outright.
  const todo = sigs.map((s) => s.signature).filter((sig) => !txCache.has(`${wallet}:${sig}`));
  for (let i = 0; i < todo.length; i += CONCURRENCY) {
    await Promise.all(
      todo.slice(i, i + CONCURRENCY).map(async (sig) => {
        const tx = await conn.getParsedTransaction(sig, { maxSupportedTransactionVersion: 0, commitment: 'confirmed' });
        if (tx) txCache.set(`${wallet}:${sig}`, swapFromTransaction(tx, wallet, desk, sig));
      }),
    );
  }
  return sigs.map((s) => txCache.get(`${wallet}:${s.signature}`)).filter((r): r is SwapRecord => !!r);
}
