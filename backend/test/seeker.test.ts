import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isSeekerOwnerForFee, SEEKER_CHECK_TIMEOUT_MS } from '../src/services/seeker/seekerService.ts';
import { tokenAmountForUsdc } from '../src/services/swap/desk.ts';

const WALLET = 'EgCTdjWbSXrPc4kD6Tt9i5GPNwHsBpY6R6x2PVhTosqA';

describe('Seeker owner fee perk', () => {
  it('is granted when the Genesis Token check says yes', async () => {
    assert.equal(await isSeekerOwnerForFee(WALLET, async () => true), true);
  });
  it('fails closed (normal fee) when the check throws', async () => {
    assert.equal(await isSeekerOwnerForFee(WALLET, async () => { throw new Error('rpc down'); }), false);
  });
  it('fails closed when mainnet is slower than the timeout', async () => {
    const slow = () => new Promise<boolean>((r) => setTimeout(() => r(true), SEEKER_CHECK_TIMEOUT_MS + 500));
    assert.equal(await isSeekerOwnerForFee(WALLET, slow), false);
  });
});

describe('desk fee', () => {
  it('a 0 fee asks for exactly the USDC value in tokens; 0.5% asks for more', () => {
    // 1 USDC at $2/token, 6 decimals → 0.5 token = 500000 base units without fee
    const free = tokenAmountForUsdc(1_000_000n, 2, 6, 0n);
    const paid = tokenAmountForUsdc(1_000_000n, 2, 6, 5n);
    assert.equal(free, 500_000n);
    assert.ok(paid > free);
  });
});
