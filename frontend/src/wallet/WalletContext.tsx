import { createContext, useContext } from 'react';
import type { WalletService } from './types';

export const WalletContext = createContext<WalletService | null>(null);

/** The app's single entry point to the user's wallet, whichever provider backs it. */
export function useWallet(): WalletService {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error('useWallet must be used inside WalletProvider');
  return ctx;
}
