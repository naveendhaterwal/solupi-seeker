import { address, createSolanaRpc } from '@solana/kit';
import { hasSeekerGenesisToken } from '@solana-mobile/skr-genesis-token';
import { getPrimarySkrDomain, getSkrDomains } from '@solana-mobile/skr-domain';
import { env } from '../../config/env.js';

/**
 * Seeker identity, read from mainnet with Solana Mobile's own packages:
 * - Genesis Token (SGT): @solana-mobile/skr-genesis-token checks Token-2022 group membership.
 * - Seeker ID: @solana-mobile/skr-domain reads the wallet's primary `.skr` name (2 getAccountInfo at most)
 *   and confirms the wallet still owns it.
 * Payments run on devnet; the same address is the user's identity on mainnet, which is where both live.
 */
const rpc = () => createSolanaRpc(env.MAINNET_RPC_URL);

/** How long a payment waits for the SGT check before charging the normal fee. */
export const SEEKER_CHECK_TIMEOUT_MS = 2500;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);
}

export function hasSgt(wallet: string): Promise<boolean> {
  return hasSeekerGenesisToken(rpc(), address(wallet));
}

/**
 * The wallet's Seeker ID: its primary `.skr` name, or else the first `.skr` name it owns (many owners
 * never pick a primary; on mainnet, alice.skr's owner hasn't). The fallback is one getProgramAccounts,
 * which is why this runs on the server, not in the app.
 */
export async function skrName(wallet: string): Promise<string | null> {
  const primary = await getPrimarySkrDomain(rpc(), address(wallet));
  if (primary) return primary;
  const all = await getSkrDomains(rpc(), address(wallet));
  return all[0] ?? null;
}

/**
 * The Seeker-owner fee perk, decided on the server so the app can't claim it. Fails closed: if mainnet
 * is slow or down, the payment goes ahead at the normal fee rather than being blocked.
 */
export async function isSeekerOwnerForFee(wallet: string, check: (w: string) => Promise<boolean> = hasSgt): Promise<boolean> {
  try {
    return await withTimeout(check(wallet), SEEKER_CHECK_TIMEOUT_MS);
  } catch {
    return false;
  }
}
