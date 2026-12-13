import { Connection, type Commitment } from '@solana/web3.js';
import { env } from '../../config/env.js';
import { log } from '../../utils/logger.js';

/**
 * Every Solana RPC call the backend makes goes through here, so one dead or rate-limited provider
 * never stops payments: the primary (SOLANA_RPC_URL) first, then each SOLANA_RPC_FALLBACK_URLS entry.
 *
 * Fails over on: network error, timeout, HTTP 429, HTTP 5xx. Does NOT fail over on a JSON-RPC
 * error inside a 200 (e.g. "blockhash not found"): that is the chain's answer, and another node
 * would say the same. Re-sending a signed transaction to a second node is safe: Solana dedupes by
 * signature, so it can land at most once.
 *
 * A provider that fails is skipped for COOLDOWN_MS so later calls don't each wait out its timeout
 * (a tiny circuit breaker, per server instance). If every provider is cooling down, all are tried
 * anyway: a stale "down" mark must never turn into a full outage.
 */
const ATTEMPT_TIMEOUT_MS = 8_000;
const COOLDOWN_MS = 30_000;

const downUntil = new Map<string, number>();

export function rpcUrls(): string[] {
  return [...new Set([env.SOLANA_RPC_URL, ...env.SOLANA_RPC_FALLBACK_URLS])];
}

/** Host only: URLs can embed API keys, so they are never logged or returned. */
export function rpcName(url: string): string {
  const host = new URL(url).hostname;
  return host.includes('rpcfast') ? 'RPC Fast' : host.includes('helius') ? 'Helius' : host;
}

const retryable = (status: number) => status === 429 || status >= 500;

/** For tests. */
export function resetRpcHealth() {
  downUntil.clear();
}

/** POSTs a JSON-RPC body to the first provider that answers. Throws only when all fail. */
export async function rpcPost(body: string, opts: { signal?: AbortSignal | null } = {}): Promise<Response> {
  const urls = rpcUrls();
  const now = Date.now();
  const healthy = urls.filter((u) => (downUntil.get(u) ?? 0) <= now);
  const order = healthy.length ? [...healthy, ...urls.filter((u) => !healthy.includes(u))] : urls;

  let lastError: unknown;
  for (const [i, url] of order.entries()) {
    const isLast = i === order.length - 1;
    try {
      const timeout = AbortSignal.timeout(ATTEMPT_TIMEOUT_MS);
      const res = await globalThis.fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
        signal: opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout,
      });
      if (retryable(res.status) && !isLast) {
        lastError = new Error(`HTTP ${res.status}`);
        markDown(url, `HTTP ${res.status}`);
        continue;
      }
      if (!retryable(res.status)) downUntil.delete(url);
      return res;
    } catch (err) {
      if (opts.signal?.aborted) throw err; // the caller gave up: don't try the next one
      lastError = err;
      markDown(url, (err as Error).name === 'TimeoutError' ? 'timeout' : 'network error');
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Solana RPC unreachable');
}

function markDown(url: string, why: string) {
  downUntil.set(url, Date.now() + COOLDOWN_MS);
  if (rpcUrls().length > 1) log.warn('SOLANA', `RPC ${rpcName(url)} failed (${why}), trying the next one`);
}

/**
 * `fetch` for web3.js: it always targets SOLANA_RPC_URL, and this swaps in the pool. Only POSTs
 * (JSON-RPC) are pooled; anything else passes through untouched.
 */
const pooledFetch = (async (input: string | URL | Request, init?: RequestInit) => {
  if ((init?.method ?? 'GET').toUpperCase() !== 'POST' || typeof init?.body !== 'string') {
    return globalThis.fetch(input, init);
  }
  return rpcPost(init.body, { signal: init.signal });
}) as typeof fetch;

/** A web3.js Connection that fails over across the RPC pool. Use this, never `new Connection(url)`. */
export function solanaConnection(commitment: Commitment = 'confirmed'): Connection {
  return new Connection(env.SOLANA_RPC_URL, { commitment, fetch: pooledFetch });
}
