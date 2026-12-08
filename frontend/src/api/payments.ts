import { getApiUrl } from '@/lib/apiUrl';
import { api } from './client';

export { ApiError } from './client';

/** Mirrors backend/src/db/schema.ts PAYMENT_STATUSES. The backend owns transitions; the app only reads. */
export type PaymentStatus =
  | 'CREATED'
  | 'SOLANA_PENDING'
  | 'SOLANA_CONFIRMED'
  | 'UPI_LINK_CREATED'
  | 'MESSAGE_SENT'
  | 'WAITING_FOR_UPI'
  | 'UPI_CONFIRMED'
  | 'COMPLETED'
  | 'EXPIRED'
  | 'SOLANA_FAILED'
  | 'UPI_LINK_FAILED'
  | 'MESSAGE_FAILED'
  | 'UPI_FAILED'
  | 'UPI_EXPIRED'
  | 'CANCELLED';

export type TransferInstructions = {
  network: 'devnet' | 'mainnet-beta';
  mint: string;
  decimals: number;
  /** Base units, as a string. */
  amount: string;
  recipient: string;
  memo: string;
  payToken?: 'USDC' | 'SOL' | 'SPL';
  solAmount?: string;
  payMint?: string;
  payTokenAmount?: string;
};

export type Payment = {
  paymentId: string;
  status: PaymentStatus;
  terminal: boolean;
  merchantName: string;
  merchantUpi: string;
  inrAmount: number;
  feeInr?: number;
  usdcAmount: number;
  exchangeRate: number;
  payToken?: 'USDC' | 'SOL' | 'SPL';
  solAmount?: string;
  /** SPL payments: the devnet test-token mint and the base units locked at creation. */
  payMint?: string;
  payTokenAmount?: string;
  solanaSignature: string | null;
  solanaStatus: 'NOT_SUBMITTED' | 'PENDING' | 'CONFIRMED' | 'FAILED';
  upiUri: string | null;
  upiStatus: 'NOT_CREATED' | 'LINK_CREATED' | 'PENDING' | 'CONFIRMED' | 'FAILED' | 'EXPIRED';
  upiReference: string | null;
  upiConfirmationSource: 'provider' | 'demo' | 'operator' | null;
  upiProofAvailable?: boolean;
  waitingForUpiSince?: string | null;
  messageStatus: 'NOT_SENT' | 'SENT' | 'SIMULATED' | 'FAILED';
  payerContact: string | null;
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  completedAt: string | null;
  transfer: TransferInstructions | null;
  /** Audit trail; present only when the backend runs in DEMO_MODE. */
  events?: { type: string; from: PaymentStatus | null; to: PaymentStatus | null; note: string | null; at: string }[];
};

export type ClientEvent =
  | 'WALLET_AUTHENTICATION_STARTED'
  | 'WALLET_AUTHENTICATED'
  | 'WALLET_APPROVAL_REQUESTED'
  | 'WALLET_APPROVED'
  | 'WALLET_REJECTED'
  | 'SOLANA_TRANSACTION_REQUESTED'
  | 'WALLET_ERROR';

export type ChainConfig = {
  network: 'devnet' | 'mainnet-beta';
  usdcMint: string;
  usdcDecimals: number;
  usdcInrRate: number;
  treasury: string | null;
  demoMode: boolean;
  upiSettlementMode?: 'operator' | 'demo';
};

export const createPayment = (input: {
  merchantName: string;
  merchantUpi: string;
  inrAmount: number;
  walletAddress: string;
  payerContact?: string;
  payToken?: 'USDC' | 'SOL' | 'SPL';
  payMint?: string;
}) => api<Payment>('POST', '/payments', input);

export const getPaymentStatus = (id: string) => api<Payment>('GET', `/payments/${id}`);

/** The wallet's real payment history (newest first). Payments that never moved money are excluded. */
export const listPayments = (wallet: string) => api<Payment[]>('GET', `/payments?wallet=${encodeURIComponent(wallet)}`);

/** Hands the signature to the backend, which verifies it independently. */
export const submitSolanaTransaction = (id: string, signature: string) => api<Payment>('POST', `/payments/${id}/solana`, { signature });

/** A fresh, desk-signed pay-with-SOL or pay-with-token transaction at the locked SOL amount. Fetch right before signing: blockhashes expire in ~60-90 s. */
export const getSolPaymentTx = (id: string) => api<{ txBase64: string }>('POST', `/payments/${id}/sol-tx`);

export const cancelPayment = (id: string) => api<Payment>('POST', `/payments/${id}/cancel`);

export const retryPayment = (id: string) => api<Payment>('POST', `/payments/${id}/retry`);

/** Best effort: lifecycle breadcrumbs for the audit trail. Never blocks the payment. */
export const reportEvent = (id: string, type: ClientEvent, detail?: string) =>
  api<void>('POST', `/payments/${id}/events`, { type, detail: detail?.slice(0, 200) }).catch(() => {});

/** DEMO_MODE backend only: simulated UPI approval, recorded as such. */
export const demoConfirmUpi = (id: string) => api<Payment>('POST', `/payments/${id}/demo/confirm-upi`);

export const getChainConfig = () => api<ChainConfig>('GET', '/config');

export const openSession = (identityToken: string, walletAddress: string) =>
  api<{ userId: string; demo: boolean }>('POST', '/auth/session', { walletAddress }, { authorization: `Bearer ${identityToken}` });

/** Public endpoint to fetch operator payment proof screenshot. */
export const getPaymentProofUrl = (id: string) => `${getApiUrl()}/api/payments/${id}/proof`;

export const TERMINAL: ReadonlySet<PaymentStatus> = new Set(['COMPLETED', 'EXPIRED', 'SOLANA_FAILED', 'UPI_FAILED', 'UPI_EXPIRED', 'CANCELLED']);
