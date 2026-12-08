import { env, GENESIS_HASH } from '../../config/env.js';
import type { Payment } from '../../db/schema.js';
import { toBaseUnits } from '../../utils/money.js';
import { log } from '../../utils/logger.js';
import { rpc, type SolanaRpcProvider } from './rpc.js';
import { verifyUsdcTransfer, type ExpectedTransfer, type VerifyResult } from './verify.js';
import { getDeskKeypair, isDeskEnabled } from '../swap/desk.js';

/** What the app needs to build the USDC transfer. All values come from the server. */
export type TransferInstructions = {
  network: typeof env.SOLANA_NETWORK;
  mint: string;
  decimals: number;
  /** Base units as a string: 11.18 USDC → "11180000". */
  amount: string;
  recipient: string;
  memo: string;
  payToken?: 'USDC' | 'SOL' | 'SPL';
  solAmount?: string;
  payMint?: string;
  payTokenAmount?: string;
};

export function transferInstructions(p: Payment): TransferInstructions | null {
  if (!env.SOLANA_TREASURY_ADDRESS) return null;
  return {
    network: env.SOLANA_NETWORK,
    mint: env.USDC_MINT_ADDRESS,
    decimals: env.USDC_DECIMALS,
    amount: toBaseUnits(p.usdcAmount, env.USDC_DECIMALS).toString(),
    recipient: env.SOLANA_TREASURY_ADDRESS,
    memo: p.id,
    payToken: p.payToken ?? 'USDC',
    solAmount: p.solLamports ?? undefined,
    payMint: p.payMint ?? undefined,
    payTokenAmount: p.payTokenAmount ?? undefined,
  };
}

export function expectedTransfer(p: Payment, signature: string, sender: string): ExpectedTransfer {
  if (!env.SOLANA_TREASURY_ADDRESS) throw new Error('SOLANA_TREASURY_ADDRESS is not configured');
  // Everything the verifier needs is on the payment row, so any serverless instance can verify it.
  const solLamportsBig = p.payToken === 'SOL' && p.solLamports ? BigInt(p.solLamports) : 0n;
  const tokenLeg = p.payToken === 'SPL' && p.payMint && p.payTokenAmount ? { mint: p.payMint, amount: BigInt(p.payTokenAmount) } : undefined;
  let deskFunded: ExpectedTransfer['deskFunded'] = undefined;
  // Always allow the desk-funded shape when a desk exists; 0n means "quote no longer in memory".
  if (isDeskEnabled()) {
    try {
      const deskKp = getDeskKeypair();
      deskFunded = {
        deskAddress: deskKp.publicKey.toBase58(),
        solAmount: solLamportsBig,
        token: tokenLeg,
      };
    } catch {
      // Devnet desk keypair fallback
    }
  }

  return {
    signature,
    mint: env.USDC_MINT_ADDRESS,
    decimals: env.USDC_DECIMALS,
    amount: toBaseUnits(p.usdcAmount, env.USDC_DECIMALS),
    sender,
    recipient: env.SOLANA_TREASURY_ADDRESS,
    memo: p.id,
    deskFunded,
  };
}

export type ConfirmationResult =
  | { kind: 'confirmed'; slot: number; blockTime: number | null }
  | { kind: 'rejected'; result: Extract<VerifyResult, { ok: false }> }
  | { kind: 'timeout' };

/**
 * Talks to Solana through a SolanaRpcProvider and reports what it found.
 * It never changes payment status — callers hand the result to PaymentStateService.
 */
export class SolanaService {
  private networkChecked: Promise<void> | null = null;

  constructor(private readonly provider: SolanaRpcProvider) {}

  /** Throws unless the RPC's genesis hash matches SOLANA_NETWORK (cached after first success). */
  assertNetwork(): Promise<void> {
    this.networkChecked ??= this.provider.getGenesisHash().then((hash) => {
      if (hash !== GENESIS_HASH[env.SOLANA_NETWORK]) {
        throw new Error(`RPC ${this.provider.name} is not on ${env.SOLANA_NETWORK} (genesis ${hash})`);
      }
      log.info('SOLANA', `RPC ${this.provider.name} is on ${env.SOLANA_NETWORK}`);
    });
    this.networkChecked.catch(() => (this.networkChecked = null));
    return this.networkChecked;
  }

  getTransaction(signature: string) {
    return this.provider.getTransaction(signature);
  }

  async verifyTransaction(expected: ExpectedTransfer) {
    await this.assertNetwork();
    const tx = await this.provider.getTransaction(expected.signature);
    if (!tx) return null;
    return { tx, result: verifyUsdcTransfer(tx, expected) };
  }

  /** Polls until the transaction is visible at `confirmed`, then verifies it. */
  async waitForConfirmation(expected: ExpectedTransfer, timeoutMs = env.SOLANA_CONFIRM_TIMEOUT_SECONDS * 1000): Promise<ConfirmationResult> {
    const deadline = Date.now() + timeoutMs;
    let delay = 1000;
    while (Date.now() < deadline) {
      try {
        const found = await this.verifyTransaction(expected);
        if (found) {
          return found.result.ok
            ? { kind: 'confirmed', slot: found.tx.slot, blockTime: found.tx.blockTime }
            : { kind: 'rejected', result: found.result };
        }
      } catch (err) {
        // Network blips are retried until the deadline; they are not a verdict.
        log.warn('SOLANA', 'RPC error while confirming, retrying', { message: (err as Error).message });
      }
      await new Promise((r) => setTimeout(r, delay));
      delay = Math.min(delay * 1.5, 4000);
    }
    return { kind: 'timeout' };
  }
}

export const solana = new SolanaService(rpc);
