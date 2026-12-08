import { createRemoteJWKSet, jwtVerify } from 'jose';
import { env } from '../../config/env.js';
import { db } from '../../db/client.js';
import { users, type User } from '../../db/schema.js';
import { HttpError } from '../../utils/errors.js';
import { log } from '../../utils/logger.js';

type LinkedAccount = { type?: string; address?: string; chain_type?: string; wallet_client_type?: string };

const jwks = env.PRIVY_APP_ID ? createRemoteJWKSet(new URL(`https://auth.privy.io/api/v1/apps/${env.PRIVY_APP_ID}/jwks.json`)) : null;

/**
 * Verifies a Privy identity token (ES256, signed by Privy) and returns the
 * user's DID plus the Solana embedded-wallet addresses Privy says they own.
 * The token is never stored or logged.
 */
async function verifyPrivyIdentity(token: string) {
  if (!jwks || !env.PRIVY_APP_ID) throw new HttpError(503, 'NOT_CONFIGURED', 'PRIVY_APP_ID is not configured');
  try {
    const { payload } = await jwtVerify(token, jwks, { issuer: 'privy.io', audience: env.PRIVY_APP_ID });
    const raw = payload['linked_accounts'];
    const linked = (typeof raw === 'string' ? JSON.parse(raw) : (raw ?? [])) as LinkedAccount[];
    const wallets = linked
      .filter((a) => a.type === 'wallet' && a.chain_type === 'solana' && a.wallet_client_type === 'privy' && a.address)
      .map((a) => a.address!);
    return { userId: payload.sub!, wallets };
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(401, 'INVALID_TOKEN', 'Identity token could not be verified');
  }
}

export type Session = { user: User; demo: boolean };

/**
 * Links an authenticated identity to its embedded wallet's public address.
 * Real mode: the wallet must appear in the verified Privy token.
 * DEMO_MODE: `demo:<deviceId>` tokens are accepted and marked as demo users.
 */
export async function openSession(bearer: string | undefined, walletAddress: string): Promise<Session> {
  if (!bearer) throw new HttpError(401, 'UNAUTHENTICATED', 'Missing identity token');

  let provider: 'privy' | 'demo';
  let providerUserId: string;
  if (bearer.startsWith('demo:')) {
    if (!env.DEMO_MODE) throw new HttpError(401, 'UNAUTHENTICATED', 'Demo identities are disabled');
    provider = 'demo';
    providerUserId = bearer.slice(5, 69);
  } else {
    const identity = await verifyPrivyIdentity(bearer);
    if (!identity.wallets.includes(walletAddress)) {
      throw new HttpError(403, 'WALLET_NOT_OWNED', 'This wallet does not belong to the signed-in user');
    }
    provider = 'privy';
    providerUserId = identity.userId;
  }

  const [user] = await db
    .insert(users)
    .values({ walletAddress, authProvider: provider, authProviderUserId: providerUserId })
    .onConflictDoUpdate({ target: users.walletAddress, set: { authProvider: provider, authProviderUserId: providerUserId, updatedAt: new Date() } })
    .returning();

  log.info('AUTH', `${provider === 'demo' ? 'DEMO identity' : 'Google (Privy)'} authenticated`, { user: user!.id });
  log.info('WALLET', 'Embedded wallet available', { wallet: walletAddress });
  return { user: user!, demo: provider === 'demo' };
}
