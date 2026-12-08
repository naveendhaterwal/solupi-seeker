import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';
import { clearMarketCache } from '../src/services/market/coingecko.js';
import { DEVNET_USDC_MINT, MAINNET_USDC_MINT } from '../src/services/swap/jupiter.js';

const originalFetch = globalThis.fetch;

async function withServer(fn: (baseUrl: string) => Promise<void>) {
  const app = createApp();
  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

describe('market Coingecko proxy', () => {
  afterEach(() => {
    globalThis.fetch = originalFetch;
    clearMarketCache();
  });

  it('listed token returns INR directly with attribution', async () => {
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = input.toString();
      assert.match(url, /\/simple\/token_price\/solana/);
      assert.match(url, new RegExp(MAINNET_USDC_ID_REGEX()));
      return new Response(
        JSON.stringify({
          [MAINNET_USDC_MINT]: {
            inr: 92.71,
            usd: 1.0,
            last_updated_at: 1765180000,
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }) as typeof fetch;

    await withServer(async (baseUrl) => {
      const res = await originalFetch(`${baseUrl}/api/market/quote?mint=${DEVNET_USDC_MINT}&inr=100`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as Record<string, unknown>;
      assert.equal(body.mint, DEVNET_USDC_MINT);
      assert.equal(body.inrPerToken, 92.71);
      assert.equal(body.usdPerToken, 1.0);
      assert.equal(body.source, 'coingecko');
      assert.equal(body.attribution, 'Price data by CoinGecko');
    });
  });

  it('unlisted token uses onchain fallback and reports source: onchain', async () => {
    const unlistedMint = '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs';
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = input.toString();
      if (url.includes('/simple/token_price/solana')) {
        return new Response(JSON.stringify({}), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('/onchain/simple/networks/solana/token_price/')) {
        return new Response(
          JSON.stringify({
            data: {
              attributes: {
                token_prices: { [unlistedMint]: '0.5' },
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.includes('/simple/price?ids=usd-coin')) {
        return new Response(JSON.stringify({ 'usd-coin': { inr: 90 } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    }) as typeof fetch;

    await withServer(async (baseUrl) => {
      const res = await originalFetch(`${baseUrl}/api/market/quote?mint=${unlistedMint}&inr=90`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as Record<string, unknown>;
      assert.equal(body.source, 'onchain');
      assert.equal(body.inrPerToken, 45);
      assert.equal(body.usdPerToken, 0.5);
      assert.equal(body.tokenAmount, 2);
      assert.equal(body.attribution, 'Price data by CoinGecko');
    });
  });

  it('caches price for 20s so second call does not hit fetch again', async () => {
    let fetchCalls = 0;
    globalThis.fetch = (async () => {
      fetchCalls += 1;
      return new Response(
        JSON.stringify({
          [MAINNET_USDC_MINT]: { inr: 92.5, usd: 1.0, last_updated_at: 1765180000 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }) as typeof fetch;

    await withServer(async (baseUrl) => {
      const res1 = await originalFetch(`${baseUrl}/api/market/quote?mint=${DEVNET_USDC_MINT}&inr=100`);
      assert.equal(res1.status, 200);
      const res2 = await originalFetch(`${baseUrl}/api/market/quote?mint=${DEVNET_USDC_MINT}&inr=200`);
      assert.equal(res2.status, 200);
      assert.equal(fetchCalls, 1);
    });
  });

  it('returns HTTP 502 MARKET_UNAVAILABLE when CoinGecko is down', async () => {
    globalThis.fetch = (async () => {
      throw new Error('ECONNREFUSED');
    }) as typeof fetch;

    await withServer(async (baseUrl) => {
      const res = await originalFetch(`${baseUrl}/api/market/quote?mint=${DEVNET_USDC_MINT}&inr=100`);
      assert.equal(res.status, 502);
      const body = (await res.json()) as { error?: { code?: string } };
      assert.equal(body.error?.code, 'MARKET_UNAVAILABLE');
    });
  });

  it('rounds tokenAmount up at the token decimals', async () => {
    globalThis.fetch = (async () => {
      return new Response(
        JSON.stringify({
          [MAINNET_USDC_MINT]: { inr: 92.71, usd: 1.0, last_updated_at: 1765180000 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }) as typeof fetch;

    await withServer(async (baseUrl) => {
      const res = await originalFetch(`${baseUrl}/api/market/quote?mint=${DEVNET_USDC_MINT}&inr=100`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as { tokenAmount: number };
      // 100 / 92.71 = 1.07863229425... -> ceil at 6 decimals = 1.078633
      assert.equal(body.tokenAmount, 1.078633);
    });
  });

  it('rejects invalid mint on /quote with 400 INVALID_MINT without calling fetch', async () => {
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      throw new Error('should not be called');
    }) as typeof fetch;

    await withServer(async (baseUrl) => {
      const res = await originalFetch(`${baseUrl}/api/market/quote?mint=not-a-mint&inr=100`);
      assert.equal(res.status, 400);
      const body = (await res.json()) as { error?: { code?: string } };
      assert.equal(body.error?.code, 'INVALID_MINT');
      assert.equal(fetchCalled, false);
    });
  });

  it('rejects invalid mint on /guard with 400 INVALID_MINT without calling fetch', async () => {
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      throw new Error('should not be called');
    }) as typeof fetch;

    await withServer(async (baseUrl) => {
      const res = await originalFetch(`${baseUrl}/api/market/guard?mint=0OIl_invalid_mint`);
      assert.equal(res.status, 400);
      const body = (await res.json()) as { error?: { code?: string } };
      assert.equal(body.error?.code, 'INVALID_MINT');
      assert.equal(fetchCalled, false);
    });
  });

  it('normalises mintAuthority, freezeAuthority, and isHoneypot to boolean | null', async () => {
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = input.toString();
      if (url.endsWith('/info')) {
        return new Response(
          JSON.stringify({
            data: {
              attributes: {
                gt_score: 79.2,
                mint_authority: 'yes',
                freeze_authority: 'no',
                is_honeypot: 'unknown',
                holders: { distribution_percentage: { top_10: '41.14' } },
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          data: {
            attributes: {
              total_reserve_in_usd: '295867893.87',
              volume_usd: { h24: '598559890.00' },
            },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }) as typeof fetch;

    await withServer(async (baseUrl) => {
      const res = await originalFetch(`${baseUrl}/api/market/guard?mint=${DEVNET_USDC_MINT}`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as Record<string, unknown>;
      assert.equal(body.mintAuthority, true);
      assert.equal(body.freezeAuthority, false);
      assert.equal(body.isHoneypot, null);
      assert.equal(body.gtScore, 79.2);
      assert.equal(body.top10HolderPct, 41.14);
      assert.equal(body.liquidityUsd, 295867893.87);
      assert.equal(body.volume24hUsd, 598559890);
      assert.equal(body.attribution, 'Price data by CoinGecko');
    });
  });
});

function MAINNET_USDC_ID_REGEX(): string {
  return MAINNET_USDC_MINT;
}
