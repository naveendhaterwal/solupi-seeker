import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GUARD_RULES, judge } from '../src/services/market/guardRules.ts';
import type { TokenGuardResult } from '../src/services/market/coingecko.ts';
import { MAINNET_USDC_MINT, SOL_MINT } from '../src/services/swap/jupiter.ts';

/** A healthy token: every rule passes. Each test changes one field. */
const healthy: TokenGuardResult = {
  gtScore: 80,
  mintAuthority: false,
  freezeAuthority: false,
  isHoneypot: false,
  top10HolderPct: 20,
  liquidityUsd: 1_000_000,
  volume24hUsd: 500_000,
};
const PAY_USD = 10;
const v = (patch: Partial<TokenGuardResult>) => judge({ ...healthy, ...patch }, PAY_USD);

describe('Spend Guard verdict', () => {
  it('green when nothing applies', () => assert.deepEqual(v({}), { level: 'green', reasons: [] }));

  it('red: honeypot', () => assert.equal(v({ isHoneypot: true }).level, 'red'));
  it('red: liquidity under 10× the payment', () => {
    const r = v({ liquidityUsd: GUARD_RULES.minLiquidityMultiple * PAY_USD - 1 });
    assert.equal(r.level, 'red');
    assert.match(r.reasons[0]!, /Too little trading/);
  });
  it('liquidity exactly 10× the payment is fine', () => assert.equal(v({ liquidityUsd: GUARD_RULES.minLiquidityMultiple * PAY_USD }).level, 'green'));
  it('red: very low CoinGecko score', () => assert.equal(v({ gtScore: GUARD_RULES.redGtScoreBelow - 1 }).level, 'red'));

  it('amber: mint authority', () => assert.deepEqual(v({ mintAuthority: true }), { level: 'amber', reasons: ['The issuer can create more of this token.'] }));
  it('amber: freeze authority', () => assert.equal(v({ freezeAuthority: true }).level, 'amber'));
  it('amber: top-10 holders over 50%', () => assert.equal(v({ top10HolderPct: GUARD_RULES.amberTop10HolderPct + 1 }).level, 'amber'));
  it('amber: low CoinGecko score', () => assert.equal(v({ gtScore: GUARD_RULES.amberGtScoreBelow - 1 }).level, 'amber'));

  it('red beats amber and lists every red reason', () => {
    const r = v({ isHoneypot: true, gtScore: 5, mintAuthority: true });
    assert.equal(r.level, 'red');
    assert.equal(r.reasons.length, 2);
  });

  it('unknown when CoinGecko has no data', () => {
    assert.equal(judge(null, PAY_USD).level, 'unknown');
    const empty = { gtScore: null, mintAuthority: null, freezeAuthority: null, isHoneypot: null, top10HolderPct: null, liquidityUsd: null, volume24hUsd: null };
    assert.deepEqual(judge(empty, PAY_USD), { level: 'unknown', reasons: ['No safety data. Pay with care.'] });
  });

  it('USDC and SOL are always green, even with a freeze authority', () => {
    assert.equal(judge({ ...healthy, freezeAuthority: true }, PAY_USD, MAINNET_USDC_MINT).level, 'green');
    assert.equal(judge(null, PAY_USD, SOL_MINT).level, 'green');
  });
});
