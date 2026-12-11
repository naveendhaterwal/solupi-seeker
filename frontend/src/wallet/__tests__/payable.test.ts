import assert from 'node:assert';
import { defaultPayKey, estimateTokensOwed, payableTokens } from '../payable';
import { DEVNET_USDC_MINT, SOL_MINT } from '../mints';
import { TEST_TOKENS } from '../testTokens';
import type { TokenInfo } from '../tokens';

const tok = (mint: string, symbol: string, amount: number, inrValue: number, inrPrice = 1): TokenInfo => ({
  mint, symbol, name: symbol, logo: null, decimals: 6, amount, baseUnits: 0n, inrValue, inrPrice,
});
const BONK = TEST_TOKENS.find((t) => t.symbol === 'BONK')!.mint;

// Pay keeps SOL, devnet USDC and the test tokens, under the keys Confirm uses; a mainnet mint has no devnet route.
assert.deepStrictEqual(
  payableTokens([
    tok(SOL_MINT, 'SOL', 1, 12000),
    tok(DEVNET_USDC_MINT, 'USDC', 2, 185),
    tok(BONK, 'BONK', 1000, 2),
    tok('DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', 'BONK', 5, 1),
  ]).map((o) => o.key),
  ['SOL', 'USDC', BONK],
);

// Pay starts on the token worth the most in rupees…
assert.strictEqual(defaultPayKey(payableTokens([tok(SOL_MINT, 'SOL', 0.05, 500), tok(BONK, 'BONK', 1e6, 2000)])), BONK);
// …and on SOL for an empty wallet, never on a stablecoin.
assert.strictEqual(defaultPayKey(payableTokens([tok(DEVNET_USDC_MINT, 'USDC', 0, 0)])), 'SOL');
assert.strictEqual(defaultPayKey([]), 'SOL');

// The estimate adds the 0.5% swap fee and rounds up: 0.56 × 92 / 12,000 × 1.005 = 0.0043148 → 0.0044 SOL.
assert.strictEqual(estimateTokensOwed(0.56, 92, 12000, 'SOL'), 0.0044);
// SKR, the Seeker token, pays no swap fee.
assert.strictEqual(estimateTokensOwed(1, 100, 10, 'SKR'), 10);
assert.strictEqual(estimateTokensOwed(1, 100, 10, 'JUP'), 10.05);
// A Seeker owner (Genesis Token) pays no swap fee on any token.
assert.strictEqual(estimateTokensOwed(1, 100, 10, 'JUP', true), 10);
// Unknown price → 0 ("unavailable"), never a division by zero.
assert.strictEqual(estimateTokensOwed(1, 92, 0, 'SOL'), 0);

console.log('payable: ok');
