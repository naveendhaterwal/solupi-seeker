import { api } from './client';

export type FaucetInfo = {
  enabled: boolean;
  max: { sol: number; usdc: number };
  available: { sol: number; usdc: number };
  cooldownSeconds: number;
};

/** Devnet airdrop limits and what the airdrop wallet holds right now. */
export const getFaucetInfo = () => api<FaucetInfo>('GET', '/faucet');

/** Sends devnet SOL, USDC and the test tokens (BONK, JUP, SKR stand-ins) to `wallet` in one transaction. */
export const requestAirdrop = (wallet: string, sol: number, usdc: number) =>
  api<{ signature: string; sol: number; usdc: number; tokens?: { symbol: string; amount: number }[] }>('POST', '/faucet', {
    wallet,
    sol,
    usdc,
    tokens: true,
  });
