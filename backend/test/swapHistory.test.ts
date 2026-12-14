import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PublicKey, type ParsedTransactionWithMeta } from '@solana/web3.js';
import { swapFromTransaction } from '../src/services/swap/history.js';
import { DEVNET_USDC_MINT } from '../src/services/swap/jupiter.js';

const W = 'So11111111111111111111111111111111111111112'; // any valid keys will do
const DESK = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TREASURY = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';

function tx(o: { sol: [number, number]; usdc: [number, number]; keys?: string[]; err?: unknown }): ParsedTransactionWithMeta {
  const bal = (owner: string, amount: number) => ({ accountIndex: 1, mint: DEVNET_USDC_MINT, owner, uiTokenAmount: { amount: String(amount), decimals: 6, uiAmount: amount / 1e6, uiAmountString: '' } });
  return {
    slot: 1,
    blockTime: 1_800_000_000,
    transaction: { signatures: ['x'], message: { accountKeys: (o.keys ?? [W, DESK]).map((k) => ({ pubkey: new PublicKey(k), signer: false, writable: true })), instructions: [], recentBlockhash: '' } },
    meta: { err: o.err ?? null, fee: 5000, preBalances: [o.sol[0], 0], postBalances: [o.sol[1], 0], preTokenBalances: [bal(W, o.usdc[0])], postTokenBalances: [bal(W, o.usdc[1])] },
  } as unknown as ParsedTransactionWithMeta;
}

test('SOL to USDC swap: SOL down, USDC up, network fee not counted', () => {
  const r = swapFromTransaction(tx({ sol: [1_000_000_000, 989_995_000], usdc: [0, 568_010] }), W, DESK, 'sig');
  assert.deepEqual(r && { d: r.direction, sol: r.solAmount, usdc: r.usdcAmount }, { d: 'SOL_TO_USDC', sol: 0.01, usdc: 0.56801 });
});

test('USDC to SOL swap', () => {
  const r = swapFromTransaction(tx({ sol: [100_000_000, 108_708_555], usdc: [568_010, 68_010] }), W, DESK, 'sig');
  assert.equal(r?.direction, 'USDC_TO_SOL');
  assert.equal(r?.usdcAmount, 0.5);
});

test('UPI payment through the desk is not a swap (wallet USDC unchanged)', () => {
  assert.equal(swapFromTransaction(tx({ sol: [1_000_000_000, 990_000_000], usdc: [100, 100] }), W, DESK, 'sig'), null);
});

test('no desk, or a failed transaction, is not a swap', () => {
  assert.equal(swapFromTransaction(tx({ sol: [1e9, 0.99e9], usdc: [0, 5e5], keys: [W, TREASURY] }), W, DESK, 'sig'), null);
  assert.equal(swapFromTransaction(tx({ sol: [1e9, 0.99e9], usdc: [0, 5e5], err: { x: 1 } }), W, DESK, 'sig'), null);
});
