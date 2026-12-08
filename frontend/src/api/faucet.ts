import { api } from './client';

export type FaucetInfo = {
  enabled: boolean;
  max: { sol: number; usdc: number };
  available: { sol: number; usdc: number };
  cooldownSeconds: number;
};

/** Devnet airdrop limits and what the airdrop wallet holds right now. */
export const getFaucetInfo = () => api<FaucetInfo>('GET', '/faucet');

/** Sends devnet SOL and/or USDC to `wallet` in one transaction; resolves once it's confirmed. */
export const requestAirdrop = (wallet: string, sol: number, usdc: number) =>
  api<{ signature: string; sol: number; usdc: number }>('POST', '/faucet', { wallet, sol, usdc });
