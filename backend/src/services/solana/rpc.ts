import { env } from '../../config/env.js';

/** The subset of a `jsonParsed` getTransaction result SolUPI reads. */
export type ParsedTransaction = {
  slot: number;
  blockTime: number | null;
  meta: {
    err: unknown;
    preBalances?: number[];
    postBalances?: number[];
    preTokenBalances?: TokenBalance[];
    postTokenBalances?: TokenBalance[];
  } | null;
  transaction: {
    signatures: string[];
    message: {
      accountKeys: { pubkey: string; signer: boolean; writable: boolean }[];
      instructions: ParsedInstruction[];
    };
  };
};
export type TokenBalance = {
  accountIndex: number;
  mint: string;
  owner?: string;
  uiTokenAmount: { amount: string; decimals: number };
};
export type ParsedInstruction = { programId: string; program?: string; parsed?: unknown };

/** Anything that can answer Solana JSON-RPC. Swap RPC Fast / Helius / public devnet freely. */
export interface SolanaRpcProvider {
  readonly name: string;
  getTransaction(signature: string): Promise<ParsedTransaction | null>;
  getGenesisHash(): Promise<string>;
}

class JsonRpcProvider implements SolanaRpcProvider {
  private id = 0;
  constructor(
    readonly name: string,
    private readonly url: string,
  ) {}

  private async call<T>(method: string, params: unknown[]): Promise<T> {
    const res = await fetch(this.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++this.id, method, params }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`RPC ${method} HTTP ${res.status}`);
    const body = (await res.json()) as { result?: T; error?: { code: number; message: string } };
    if (body.error) throw new Error(`RPC ${method} ${body.error.code}: ${body.error.message}`);
    return body.result as T;
  }

  getTransaction(signature: string) {
    return this.call<ParsedTransaction | null>('getTransaction', [
      signature,
      { encoding: 'jsonParsed', commitment: 'confirmed', maxSupportedTransactionVersion: 0 },
    ]);
  }

  getGenesisHash() {
    return this.call<string>('getGenesisHash', []);
  }
}

/** Provider name only (the URL can carry an API key, so it is never logged). */
function nameFor(url: string) {
  const host = new URL(url).hostname;
  return host.includes('rpcfast') ? 'RPC Fast' : host;
}

export const rpc: SolanaRpcProvider = new JsonRpcProvider(nameFor(env.SOLANA_RPC_URL), env.SOLANA_RPC_URL);
