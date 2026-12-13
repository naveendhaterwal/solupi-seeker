import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { env } from '../src/config/env.js';
import { resetRpcHealth, rpcPost, solanaConnection } from '../src/services/solana/rpcPool.js';
import { backupUsdPrice, clearBackupPrices, rememberUsdPrice } from '../src/services/market/backupPrice.js';

const originalFetch = globalThis.fetch;
const PRIMARY = 'https://primary.example/rpc';
const BACKUP = 'https://backup.example/rpc';
const ok = (result: unknown, id: unknown = 1) => new Response(JSON.stringify({ jsonrpc: '2.0', id, result }), { status: 200 });

/** Fake fetch: answers per URL, records the order of URLs hit. */
function fake(answers: Record<string, (id: unknown) => Response | Promise<Response>>) {
  const hits: string[] = [];
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    hits.push(u);
    const a = answers[u];
    if (!a) throw new Error(`unexpected ${u}`);
    let id: unknown = 1;
    try {
      id = (JSON.parse(String(init?.body)) as { id?: unknown }).id ?? 1;
    } catch {
      // not JSON: keep 1
    }
    return a(id);
  }) as typeof fetch;
  return hits;
}

describe('RPC failover pool', () => {
  const saved = { primary: env.SOLANA_RPC_URL, backups: env.SOLANA_RPC_FALLBACK_URLS };
  beforeEach(() => {
    env.SOLANA_RPC_URL = PRIMARY;
    env.SOLANA_RPC_FALLBACK_URLS = [BACKUP];
    resetRpcHealth();
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
    env.SOLANA_RPC_URL = saved.primary;
    env.SOLANA_RPC_FALLBACK_URLS = saved.backups;
  });

  it('uses the primary when it answers', async () => {
    const hits = fake({ [PRIMARY]: () => ok(1) });
    const res = await rpcPost('{}');
    assert.deepEqual(await res.json(), { jsonrpc: '2.0', id: 1, result: 1 });
    assert.deepEqual(hits, [PRIMARY]);
  });

  it('fails over on 429, 5xx and network errors', async () => {
    for (const bad of [() => new Response('', { status: 429 }), () => new Response('', { status: 503 }), () => Promise.reject(new TypeError('fetch failed'))]) {
      resetRpcHealth();
      const hits = fake({ [PRIMARY]: bad, [BACKUP]: () => ok(2) });
      const res = await rpcPost('{}');
      assert.equal(((await res.json()) as { result: number }).result, 2);
      assert.deepEqual(hits, [PRIMARY, BACKUP]);
    }
  });

  it('does not fail over on a JSON-RPC error: that is the chain answering', async () => {
    const hits = fake({ [PRIMARY]: () => new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, error: { code: -32002, message: 'Blockhash not found' } }), { status: 200 }) });
    const res = await rpcPost('{}');
    assert.equal(res.status, 200);
    assert.deepEqual(hits, [PRIMARY]);
  });

  it('skips a failed provider for a while, then tries it again when all else fails', async () => {
    let hits = fake({ [PRIMARY]: () => new Response('', { status: 429 }), [BACKUP]: () => ok(2) });
    await rpcPost('{}');
    hits = fake({ [PRIMARY]: () => ok(1), [BACKUP]: () => ok(2) });
    await rpcPost('{}');
    assert.deepEqual(hits, [BACKUP], 'primary is cooling down, so the backup goes first');
    hits = fake({ [PRIMARY]: () => ok(1), [BACKUP]: () => Promise.reject(new TypeError('down')) });
    const res = await rpcPost('{}');
    assert.equal(((await res.json()) as { result: number }).result, 1, 'a cooling-down provider is still the last resort');
    assert.deepEqual(hits, [BACKUP, PRIMARY]);
  });

  it('returns the last answer when every provider rate-limits, and throws when all are unreachable', async () => {
    fake({ [PRIMARY]: () => new Response('', { status: 429 }), [BACKUP]: () => new Response('', { status: 429 }) });
    assert.equal((await rpcPost('{}')).status, 429);
    resetRpcHealth();
    fake({ [PRIMARY]: () => Promise.reject(new TypeError('x')), [BACKUP]: () => Promise.reject(new TypeError('y')) });
    await assert.rejects(rpcPost('{}'));
  });

  it('web3.js Connection fails over too', async () => {
    const hits = fake({
      [PRIMARY]: () => new Response('', { status: 503 }),
      [BACKUP]: (id) => ok({ context: { slot: 1 }, value: 42 }, id),
    });
    const lamports = await solanaConnection().getBalance(new (await import('@solana/web3.js')).PublicKey('11111111111111111111111111111111'));
    assert.equal(lamports, 42);
    assert.deepEqual(hits, [PRIMARY, BACKUP]);
  });
});

describe('Backup token price', () => {
  const JUP = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
  afterEach(() => {
    globalThis.fetch = originalFetch;
    clearBackupPrices();
  });

  it('prefers the last good CoinGecko price while it is fresh', async () => {
    fake({});
    rememberUsdPrice(JUP, 0.21);
    assert.deepEqual(await backupUsdPrice(JUP), { usd: 0.21, source: 'last-good' });
  });

  it('falls back to the deepest DexScreener pair where the token is the base', async () => {
    fake({
      [`https://api.dexscreener.com/tokens/v1/solana/${JUP}`]: () =>
        new Response(JSON.stringify([
          { baseToken: { address: JUP }, priceUsd: '0.19', liquidity: { usd: 1000 } },
          { baseToken: { address: JUP }, priceUsd: '0.20', liquidity: { usd: 400000 } },
          { baseToken: { address: 'OTHER' }, priceUsd: '5', liquidity: { usd: 9e9 } },
        ])),
    });
    assert.deepEqual(await backupUsdPrice(JUP), { usd: 0.2, source: 'dexscreener' });
  });

  it('returns null rather than guessing when DexScreener fails', async () => {
    fake({ [`https://api.dexscreener.com/tokens/v1/solana/${JUP}`]: () => new Response('', { status: 500 }) });
    assert.equal(await backupUsdPrice(JUP), null);
  });
});
