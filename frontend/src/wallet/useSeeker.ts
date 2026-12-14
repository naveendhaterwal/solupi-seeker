import { useState } from 'react';
import { useCommitEffect } from '@/lib/useCommitEffect';
import { getSeekerProfile, type SeekerProfile } from '@/api/market';

/**
 * Seeker identity for a wallet, from the backend (which reads mainnet with Solana Mobile's packages):
 * hasSgt = holds a Seeker Genesis Token; skrName = its Seeker ID such as "alice.skr".
 * Cached per address for the session, so Profile, Pay and Confirm share one request. A failed read
 * is "unknown" and shows nothing; it is retried next time a screen asks.
 */
const cache = new Map<string, Promise<SeekerProfile>>();
const EMPTY: SeekerProfile = { hasSgt: null, skrName: null };

function load(address: string): Promise<SeekerProfile> {
  let p = cache.get(address);
  if (!p) {
    p = getSeekerProfile(address).catch((err) => {
      cache.delete(address);
      throw err;
    });
    cache.set(address, p);
  }
  return p;
}

export function useSeeker(address: string | null | undefined): SeekerProfile {
  const [profile, setProfile] = useState<{ address: string; value: SeekerProfile } | null>(null);
  useCommitEffect(() => {
    if (!address) return;
    let live = true;
    load(address)
      .then((value) => live && setProfile({ address, value }))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [address]);
  // Keyed by address, so a switched wallet never shows the previous wallet's name for a frame.
  return profile && profile.address === address ? profile.value : EMPTY;
}
