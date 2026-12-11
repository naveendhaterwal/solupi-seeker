import { useCallback, useRef, useState } from 'react';
import { ApiError } from '@/api/client';
import { getFaucetInfo, requestAirdrop } from '@/api/faucet';

/** What one tap of "Get test funds" asks for, on top of the test tokens (BONK, JUP, SKR). */
const ONE_TAP_SOL = 0.05;
const ONE_TAP_USDC = 2;

export type TestFundsResult = { ok: true } | { ok: false; message: string };

/**
 * One-tap devnet airdrop, shared by Wallet-ready, Pay and Wallet so a new user can fund the
 * wallet from wherever they are. Fees only in SOL: judges pay with the test tokens (minted fresh
 * each time), so the shared airdrop wallet lasts for many users.
 */
export function useTestFunds(address: string | null | undefined) {
  const [funding, setFunding] = useState(false);
  // A ref, not the state: two fast taps in one frame must not send two airdrops.
  const inFlight = useRef(false);

  const getTestFunds = useCallback(async (): Promise<TestFundsResult> => {
    if (!address) return { ok: false, message: 'Your wallet isn’t ready yet.' };
    if (inFlight.current) return { ok: false, message: 'Test funds are already on the way.' };
    inFlight.current = true;
    setFunding(true);
    try {
      const info = await getFaucetInfo();
      await requestAirdrop(address, Math.min(ONE_TAP_SOL, info.max.sol), Math.min(ONE_TAP_USDC, info.max.usdc));
      return { ok: true };
    } catch (err) {
      // The API's own message when it has one, e.g. the 60 s cooldown ("Wait 42 s before the next airdrop").
      return { ok: false, message: err instanceof ApiError && err.code !== 'NETWORK' ? err.message : 'Couldn’t get test funds. Try again.' };
    } finally {
      inFlight.current = false;
      setFunding(false);
    }
  }, [address]);

  return { funding, getTestFunds };
}
