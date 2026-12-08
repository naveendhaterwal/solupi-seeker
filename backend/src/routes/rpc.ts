import { Router } from 'express';
import { env } from '../config/env.js';

/**
 * JSON-RPC pass-through to the backend's Solana RPC, so the app never hits the rate-limited public
 * devnet node and the RPC key (if the URL has one) stays on the server.
 *
 * Only the methods the app uses (plus a few harmless reads) are allowed: this is not an open relay
 * for heavy calls like getProgramAccounts. Signed transactions pass through untouched; the backend
 * can't sign or change them.
 */
export const RPC_METHODS = new Set([
  'getBalance',
  'getParsedTokenAccountsByOwner',
  'getTokenAccountsByOwner',
  'getTokenAccountBalance',
  'getAccountInfo',
  'getMultipleAccounts',
  'getLatestBlockhash',
  'isBlockhashValid',
  'getBlockHeight',
  'getSlot',
  'getEpochInfo',
  'getSignatureStatuses',
  'getTransaction',
  'getFeeForMessage',
  'getMinimumBalanceForRentExemption',
  'getGenesisHash',
  'getVersion',
  'getHealth',
  'simulateTransaction',
  'sendTransaction',
]);

const MAX_BATCH = 20;
const UPSTREAM_TIMEOUT_MS = 10_000;

type RpcCall = { jsonrpc?: string; id?: unknown; method?: unknown };

const rpcError = (id: unknown, code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

export const rpcRouter = Router();

rpcRouter.post('/', async (req, res) => {
  const body: unknown = req.body;
  const calls = (Array.isArray(body) ? body : [body]) as RpcCall[];
  if (calls.length === 0 || calls.length > MAX_BATCH) {
    return res.status(400).json(rpcError(null, -32600, `Send 1 to ${MAX_BATCH} calls`));
  }
  const bad = calls.find((c) => !c || typeof c !== 'object' || typeof c.method !== 'string' || !RPC_METHODS.has(c.method));
  if (bad !== undefined) {
    const method = bad && typeof bad === 'object' && typeof bad.method === 'string' ? bad.method : 'unknown';
    return res.status(400).json(rpcError(bad?.id, -32601, `Method not allowed: ${method}`));
  }

  try {
    const upstream = await fetch(env.SOLANA_RPC_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    // Status and body as the RPC sent them, so web3.js sees exactly what it would have seen directly.
    res.status(upstream.status).type('application/json').send(await upstream.text());
  } catch {
    // Never echo the upstream error: it can contain the RPC URL and its key.
    res.status(502).json(rpcError(Array.isArray(body) ? null : calls[0]?.id, -32603, 'Solana RPC unreachable'));
  }
});
