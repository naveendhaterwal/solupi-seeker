import { z } from 'zod';
import { isPublicKey, isSignature } from '../utils/base58.js';

/** NPCI VPA shape: handle@psp */
const VPA = /^[a-z0-9._-]{2,256}@[a-z][a-z0-9.-]{1,64}$/;
/** UPI's per-transaction ceiling for P2M is ₹1,00,000 for most categories. */
const MAX_INR = 100_000;

/** Base58 that decodes to exactly 32 bytes. */
export const solanaAddress = z.string().trim().refine(isPublicKey, 'Not a valid Solana address');

export const createPaymentBody = z.object({
  merchantName: z.string().trim().min(1).max(80),
  merchantUpi: z.string().trim().toLowerCase().regex(VPA, 'Not a valid UPI ID'),
  inrAmount: z
    .number()
    .positive()
    .max(MAX_INR)
    .refine((n) => Math.abs(Math.round(n * 100) - n * 100) < 1e-6, 'At most 2 decimal places'),
  payerContact: z
    .string()
    .transform((s) => s.replace(/[\s()-]/g, ''))
    .transform((s) => (/^[6-9]\d{9}$/.test(s) ? `+91${s}` : s))
    .pipe(z.string().regex(/^\+91[6-9]\d{9}$/, 'Must be an Indian mobile number'))
    .optional(),
  walletAddress: solanaAddress,
  payToken: z.enum(['USDC', 'SOL', 'SPL']).optional().default('USDC'),
  /** Required when payToken is SPL: the devnet test-token mint to pay with. */
  payMint: solanaAddress.optional(),
}).refine((b) => b.payToken !== 'SPL' || Boolean(b.payMint), { message: 'payMint is required to pay with a token', path: ['payMint'] });

export const paymentIdParams = z.object({
  id: z.string().regex(/^SP-[2-9A-HJ-NP-Z]{8}$/, 'Not a valid payment ID'),
});

/** Solana transaction signature: base58 that decodes to exactly 64 bytes. */
export const solanaSubmitBody = z.object({
  signature: z.string().trim().refine(isSignature, 'Not a valid Solana signature'),
});

/** Milestones the app reports. They are recorded, never trusted to change status. */
export const CLIENT_EVENTS = [
  'WALLET_AUTHENTICATION_STARTED',
  'WALLET_AUTHENTICATED',
  'WALLET_APPROVAL_REQUESTED',
  'WALLET_APPROVED',
  'WALLET_REJECTED',
  'SOLANA_TRANSACTION_REQUESTED',
  'WALLET_ERROR',
] as const;

export const clientEventBody = z.object({
  type: z.enum(CLIENT_EVENTS),
  detail: z.string().max(200).optional(),
});

export const listPaymentsQuery = z.object({ wallet: solanaAddress });
