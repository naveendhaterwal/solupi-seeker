import fs from 'node:fs';
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createMintToCheckedInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token';
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from '@solana/web3.js';
import { env } from '../../config/env.js';
import { HttpError } from '../../utils/errors.js';
import { TEST_TOKENS } from '../market/testTokens.js';

/**
 * Devnet airdrop for demos: sends test SOL and/or USDC from the permanent devnet
 * test wallet (the "funder") to a user's wallet. Devnet only, capped per request,
 * with a per-wallet cooldown, because anyone who can reach the API can call it.
 */
export const FAUCET_MAX = { sol: 0.5, usdc: 5 } as const;
/** SOL the funder always keeps for its own fees and token-account rent. */
const FUNDER_SOL_RESERVE = 0.05;
export const FAUCET_COOLDOWN_MS = 60_000;

let cachedFunder: Keypair | null = null;
const lastDropByWallet = new Map<string, number>();

export function isFaucetEnabled(): boolean {
  return env.SOLANA_NETWORK === 'devnet' && Boolean(env.FAUCET_KEYPAIR || env.FAUCET_KEYPAIR_PATH);
}

/** Loads the funder key without ever logging the secret. */
function getFunder(): Keypair {
  if (!isFaucetEnabled()) throw new HttpError(503, 'FAUCET_UNAVAILABLE', 'Airdrop is only available on devnet');
  if (!cachedFunder) {
    try {
      const content = env.FAUCET_KEYPAIR ?? fs.readFileSync(env.FAUCET_KEYPAIR_PATH!, 'utf8');
      cachedFunder = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(content) as number[]));
    } catch (err) {
      throw new HttpError(503, 'FAUCET_UNAVAILABLE', 'Could not load the airdrop wallet', err);
    }
  }
  return cachedFunder;
}

const usdcMint = () => new PublicKey(env.USDC_MINT_ADDRESS);
const floorTo = (n: number, dp: number) => Math.floor(n * 10 ** dp) / 10 ** dp;

export type FaucetInfo = {
  enabled: boolean;
  /** What one request can send now: the per-request cap, or less when the funder is running low. */
  max: { sol: number; usdc: number };
  /** The funder's spendable balance, after its fee reserve. */
  available: { sol: number; usdc: number };
  cooldownSeconds: number;
};

export async function getFaucetInfo(connectionOverride?: Connection, funderOverride?: Keypair): Promise<FaucetInfo> {
  if (!funderOverride && !isFaucetEnabled()) {
    return { enabled: false, max: { sol: 0, usdc: 0 }, available: { sol: 0, usdc: 0 }, cooldownSeconds: 0 };
  }
  const conn = connectionOverride ?? new Connection(env.SOLANA_RPC_URL, 'confirmed');
  const funder = (funderOverride ?? getFunder()).publicKey;
  const lamports = await conn.getBalance(funder);
  const accts = await conn.getParsedTokenAccountsByOwner(funder, { mint: usdcMint() });
  const usdc = accts.value.reduce((s, a) => s + Number(a.account.data.parsed.info.tokenAmount.uiAmount ?? 0), 0);
  const available = { sol: floorTo(Math.max(0, lamports / LAMPORTS_PER_SOL - FUNDER_SOL_RESERVE), 4), usdc: floorTo(usdc, 2) };
  return {
    enabled: true,
    available,
    max: { sol: Math.min(FAUCET_MAX.sol, available.sol), usdc: Math.min(FAUCET_MAX.usdc, available.usdc) },
    cooldownSeconds: FAUCET_COOLDOWN_MS / 1000,
  };
}

export async function sendAirdrop(params: {
  wallet: string;
  sol: number;
  usdc: number;
  /** Also mint each devnet test token (BONK, JUP, SKR stand-ins). The faucet wallet is their mint authority. */
  tokens?: boolean;
  connectionOverride?: Connection;
  funderOverride?: Keypair;
  now?: number;
}): Promise<{ signature: string; sol: number; usdc: number; tokens: { symbol: string; amount: number }[] }> {
  const { wallet, connectionOverride, funderOverride } = params;
  const now = params.now ?? Date.now();
  const sol = floorTo(params.sol, 4);
  const usdc = floorTo(params.usdc, 2);

  const tokens = params.tokens ? TEST_TOKENS : [];
  if (!(sol >= 0 && usdc >= 0) || (sol === 0 && usdc === 0 && tokens.length === 0)) {
    throw new HttpError(400, 'INVALID_AMOUNT', 'Choose some SOL or USDC to airdrop');
  }
  if (sol > FAUCET_MAX.sol || usdc > FAUCET_MAX.usdc) {
    throw new HttpError(400, 'OVER_LIMIT', `At most ${FAUCET_MAX.sol} SOL and ${FAUCET_MAX.usdc} USDC per airdrop`);
  }

  let dest: PublicKey;
  try {
    dest = new PublicKey(wallet);
  } catch {
    throw new HttpError(400, 'INVALID_REQUEST', 'Invalid wallet address');
  }
  const funder = funderOverride ?? getFunder();
  // Sending to our own wallets would only move money in a circle.
  const ours = [funder.publicKey.toBase58(), env.SOLANA_TREASURY_ADDRESS];
  if (ours.includes(dest.toBase58())) throw new HttpError(400, 'INVALID_REQUEST', 'That wallet can’t receive an airdrop');

  const last = lastDropByWallet.get(dest.toBase58());
  if (last !== undefined && now - last < FAUCET_COOLDOWN_MS) {
    const wait = Math.ceil((FAUCET_COOLDOWN_MS - (now - last)) / 1000);
    throw new HttpError(429, 'COOLDOWN', `Wait ${wait} s before the next airdrop`);
  }

  const info = await getFaucetInfo(connectionOverride, funder);
  if (sol > info.available.sol || usdc > info.available.usdc) {
    throw new HttpError(409, 'FAUCET_LOW', 'The airdrop wallet doesn’t have that much right now');
  }

  const tx = new Transaction();
  if (sol > 0) {
    tx.add(SystemProgram.transfer({ fromPubkey: funder.publicKey, toPubkey: dest, lamports: Math.round(sol * LAMPORTS_PER_SOL) }));
  }
  if (usdc > 0) {
    const mint = usdcMint();
    const src = getAssociatedTokenAddressSync(mint, funder.publicKey);
    const dst = getAssociatedTokenAddressSync(mint, dest);
    tx.add(createAssociatedTokenAccountIdempotentInstruction(funder.publicKey, dst, dest, mint));
    tx.add(createTransferCheckedInstruction(src, mint, dst, funder.publicKey, BigInt(Math.round(usdc * 10 ** env.USDC_DECIMALS)), env.USDC_DECIMALS));
  }

  for (const t of tokens) {
    const mint = new PublicKey(t.devnetMint);
    const dst = getAssociatedTokenAddressSync(mint, dest);
    tx.add(createAssociatedTokenAccountIdempotentInstruction(funder.publicKey, dst, dest, mint));
    tx.add(createMintToCheckedInstruction(mint, dst, funder.publicKey, BigInt(t.faucetAmount) * 10n ** BigInt(t.decimals), t.decimals));
  }

  // Claim the cooldown before sending, so two quick taps can't both pass the check.
  lastDropByWallet.set(dest.toBase58(), now);
  const conn = connectionOverride ?? new Connection(env.SOLANA_RPC_URL, 'confirmed');
  try {
    const signature = await sendAndConfirmTransaction(conn, tx, [funder]);
    return { signature, sol, usdc, tokens: tokens.map((t) => ({ symbol: t.symbol, amount: t.faucetAmount })) };
  } catch (err) {
    lastDropByWallet.delete(dest.toBase58());
    throw new HttpError(502, 'AIRDROP_FAILED', 'The airdrop transaction didn’t go through', err);
  }
}

/** Test hook. */
export function resetFaucetState() {
  lastDropByWallet.clear();
  cachedFunder = null;
}
