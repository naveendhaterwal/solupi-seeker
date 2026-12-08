import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';

const originalFetch = globalThis.fetch;

async function withServer(fn: (baseUrl: string) => Promise<void>) {
  const server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

const post = (baseUrl: string, body: unknown) =>
  originalFetch(`${baseUrl}/api/rpc`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

describe('RPC proxy', () => {
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('forwards an allowed call and returns the upstream answer as is', async () => {
    let forwarded: unknown;
    globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      forwarded = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { value: 5 } }), { status: 200 });
    }) as typeof fetch;
    await withServer(async (baseUrl) => {
      const call = { jsonrpc: '2.0', id: 1, method: 'getBalance', params: ['11111111111111111111111111111111'] };
      const res = await post(baseUrl, call);
      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), { jsonrpc: '2.0', id: 1, result: { value: 5 } });
      assert.deepEqual(forwarded, call);
    });
  });

  it('refuses a method outside the allowlist without calling upstream', async () => {
    let called = false;
    globalThis.fetch = (async () => {
      called = true;
      return new Response('{}');
    }) as typeof fetch;
    await withServer(async (baseUrl) => {
      const res = await post(baseUrl, [
        { jsonrpc: '2.0', id: 1, method: 'getBalance', params: [] },
        { jsonrpc: '2.0', id: 2, method: 'getProgramAccounts', params: [] },
      ]);
      assert.equal(res.status, 400);
      const body = (await res.json()) as { id: number; error: { code: number; message: string } };
      assert.equal(body.id, 2);
      assert.equal(body.error.code, -32601);
      assert.equal(called, false);
    });
  });

  it('passes a 429 through and hides upstream failure details', async () => {
    globalThis.fetch = (async () => new Response('{"error":"rate limited"}', { status: 429 })) as typeof fetch;
    await withServer(async (baseUrl) => {
      const res = await post(baseUrl, { jsonrpc: '2.0', id: 1, method: 'getSlot' });
      assert.equal(res.status, 429);
    });
    globalThis.fetch = (async () => {
      throw new Error('connect ECONNREFUSED https://secret-rpc.example/?api-key=abc');
    }) as typeof fetch;
    await withServer(async (baseUrl) => {
      const res = await post(baseUrl, { jsonrpc: '2.0', id: 7, method: 'getSlot' });
      assert.equal(res.status, 502);
      const text = await res.text();
      assert.doesNotMatch(text, /api-key|secret-rpc/);
    });
  });
});
