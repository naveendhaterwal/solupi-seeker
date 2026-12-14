import type { ImageSource } from 'expo-image';
import type { PaymentStatus } from '@/components/feedback/StatusBadge';

/** Static app constants and the one neutral example merchant. No user data lives here. */

export const RATE = 96.80; // ₹ per USDC (live feed synced from backend)
export const NETWORK = 'Devnet';
/** Solana's base fee: 5,000 lamports per signature. */
export const NETWORK_FEE_SOL = 0.000005;

export type Party = {
  id: string;
  name: string;
  upiId: string;
  category: string;
  logo?: ImageSource | number;
  initials?: string;
  verified?: boolean;
  kind: 'merchant' | 'person';
  upiHandle?: string;
  providerName?: string;
  bankName?: string;
  bankConfidence?: 'high' | 'medium' | 'low' | 'unknown';
  amount?: number;
};

/** Neutral example merchant used by onboarding. No user data lives here. */
const partyData: Record<string, Party> = {
  solupiCafe: { id: 'solupiCafe', name: 'SolUPI Cafe', upiId: 'solupicafe@upi', category: 'Food & Beverage', initials: 'SC', verified: true, kind: 'merchant', upiHandle: 'upi', providerName: 'BHIM UPI', bankConfidence: 'low' },
};

export type PartyId = string;
export const parties: Record<string, Party> = partyData;

/** Dynamically registers a newly scanned UPI merchant so the entire app can reference it by ID. */
export function registerParty(p: Party): Party {
  parties[p.id] = p;
  return p;
}

export type Transaction = {
  id: string;
  /** A UPI payment (default) or a devnet SOL ⇄ USDC swap read from Solana. */
  kind?: 'payment' | 'swap';
  partyId: PartyId;
  amountInr: number;
  feeInr?: number;
  usdc: number;
  direction: 'debit' | 'credit';
  status: PaymentStatus;
  /** ISO timestamp, IST. */
  at: string;
  upiRef: string;
  signature: string;
  note?: string;
  /** ₹ per USDC locked for this payment (backend quote). */
  rate?: number;
  /** UPI leg was confirmed by the DEMO button, not a bank. */
  demoUpi?: boolean;
  /** Who confirmed the UPI leg: operator, demo, or provider. */
  upiConfirmationSource?: 'provider' | 'demo' | 'operator' | null;
  /** Whether the operator uploaded a payment proof screenshot. */
  upiProofAvailable?: boolean;
  /** Server timestamp when the payment entered WAITING_FOR_UPI. */
  waitingForUpiSince?: string | null;
  /** Display name of the merchant when party is dynamic. */
  merchantName?: string;
  /** What left the wallet: "0.56 USDC", "0.004213 SOL" or "290,103.09 test BONK". */
  paidWith?: string;
  /** Authoritative audit events from payment_events. */
  events?: { type: string; from: string | null; to: string | null; note: string | null; at: string }[];
};

/** Merchant returned by the simulated QR scan. */
export const SCANNED_MERCHANT: PartyId = 'solupiCafe';
export const QUICK_AMOUNTS = [100, 250, 500, 1000] as const;
