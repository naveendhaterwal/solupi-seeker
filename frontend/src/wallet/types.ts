import type { Connection, Transaction } from '@solana/web3.js';

/** 'demo': a devnet key stored on this phone. 'mwa': Solana Mobile Wallet Adapter. */
export type WalletKind = 'demo' | 'mwa';

export type WalletStatus =
  | 'initializing' // SDK restoring a session
  | 'signedOut'
  | 'signingIn'
  | 'creatingWallet' // the device key is being created or loaded
  | 'ready'
  | 'error';

export type WalletUser = {
  id: string;
  name: string | null;
  email: string | null;
};

/**
 * The only wallet API the app uses, so a different wallet provider can be
 * added later without touching screens.
 */
export interface WalletService {
  readonly kind: WalletKind;
  readonly status: WalletStatus;
  readonly error: string | null;
  readonly user: WalletUser | null;
  /** Public Solana address of the user's embedded wallet. */
  readonly address: string | null;
  /** A device wallet key is saved here, so onboarding offers "Open my wallet" instead of "Create wallet". */
  readonly hasLocalWallet: boolean;

  /** Creates the device wallet, or opens the saved one (same key every time). */
  openWallet(): Promise<void>;
  signOut(): Promise<void>;
  /** Signs out and deletes the wallet key stored on this phone (devnet). */
  reset(): Promise<void>;
  /** Proof of identity for the backend (`demo:<address>`). */
  getIdentityToken(): Promise<string | null>;
  /** Signs with the user's wallet and broadcasts. Call only after the user approved in the UI. */
  signAndSendTransaction(tx: Transaction, connection: Connection): Promise<string>;
}

export class WalletError extends Error {
  constructor(
    readonly code: 'SIGN_IN_FAILED' | 'WALLET_UNAVAILABLE' | 'TRANSACTION_FAILED',
    message: string,
  ) {
    super(message);
  }
}
