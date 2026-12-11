import { index, integer, jsonb, numeric, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

/** Every state a payment can be in. Transitions live in services/payment/stateMachine.ts. */
export const PAYMENT_STATUSES = [
  'CREATED',
  'SOLANA_PENDING',
  'SOLANA_CONFIRMED',
  'UPI_LINK_CREATED',
  'MESSAGE_SENT',
  'WAITING_FOR_UPI',
  'UPI_CONFIRMED',
  'COMPLETED',
  // Failures
  'EXPIRED',
  'SOLANA_FAILED',
  'UPI_LINK_FAILED',
  'MESSAGE_FAILED',
  'UPI_FAILED',
  'UPI_EXPIRED',
  'CANCELLED',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const paymentStatus = pgEnum('payment_status', PAYMENT_STATUSES);
export const solanaStatus = pgEnum('solana_status', ['NOT_SUBMITTED', 'PENDING', 'CONFIRMED', 'FAILED']);
export const upiStatus = pgEnum('upi_status', ['NOT_CREATED', 'LINK_CREATED', 'PENDING', 'CONFIRMED', 'FAILED', 'EXPIRED']);
export const messageStatus = pgEnum('message_status', ['NOT_SENT', 'SENT', 'SIMULATED', 'FAILED']);

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const authProvider = pgEnum('auth_provider', ['privy', 'demo']);
export const upiConfirmationSource = pgEnum('upi_confirmation_source', ['provider', 'demo', 'operator']);
export const payToken = pgEnum('pay_token', ['USDC', 'SOL', 'SPL']);

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Public Solana address of the user's embedded wallet. Never a key. */
    walletAddress: text('wallet_address').notNull().unique(),
    /** Who vouched for this identity; null until the app opens a session. */
    authProvider: authProvider('auth_provider'),
    /** Provider's stable user ID (Privy DID). No OAuth tokens are stored. */
    authProviderUserId: text('auth_provider_user_id'),
    ...timestamps,
  },
  (t) => [uniqueIndex('users_auth_identity_idx').on(t.authProvider, t.authProviderUserId)],
);

export const payments = pgTable(
  'payments',
  {
    id: text('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),

    merchantName: text('merchant_name').notNull(),
    merchantUpi: text('merchant_upi').notNull(),
    // Exact decimals: ₹ to the paisa, USDC to its 6 on-chain decimals.
    inrAmount: numeric('inr_amount', { precision: 12, scale: 2 }).notNull(),
    usdcAmount: numeric('usdc_amount', { precision: 18, scale: 6 }).notNull(),
    exchangeRate: numeric('exchange_rate', { precision: 12, scale: 4 }).notNull(),
    payToken: payToken('pay_token').default('USDC').notNull(),
    solLamports: text('sol_lamports'),
    /** SPL payments: the devnet mint paid with, and the base units locked when the payment was created. */
    payMint: text('pay_mint'),
    payTokenAmount: text('pay_token_amount'),
    /** Desk fee locked at creation, parts per thousand (5 = 0.5%). Null on rows made before it existed. */
    deskFeePerMille: integer('desk_fee_per_mille'),

    solanaTxSignature: text('solana_tx_signature').unique(),
    solanaStatus: solanaStatus('solana_status').notNull().default('NOT_SUBMITTED'),

    upiUri: text('upi_uri'),
    upiStatus: upiStatus('upi_status').notNull().default('NOT_CREATED'),
    /** UTR. Unique: one bank transfer can't settle two payments. */
    upiReference: text('upi_reference').unique(),
    /** Who said the UPI leg was paid: a real provider callback, or the DEMO button. */
    upiConfirmationSource: upiConfirmationSource('upi_confirmation_source'),
    /** Telegram file_id of the operator's payment screenshot, and the approver's chat ID. */
    upiProofFileId: text('upi_proof_file_id'),
    upiApprovedBy: text('upi_approved_by'),

    payerContact: text('payer_contact'),
    messageStatus: messageStatus('message_status').notNull().default('NOT_SENT'),

    status: paymentStatus('status').notNull().default('CREATED'),
    failureReason: text('failure_reason'),

    ...timestamps,
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (t) => [index('payments_user_idx').on(t.userId), index('payments_status_idx').on(t.status)],
);

/**
 * Append-only audit trail. Status changes (fromStatus → toStatus) and lifecycle
 * milestones that don't change status (wallet approval, signature received…).
 */
export const paymentEvents = pgTable(
  'payment_events',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    paymentId: text('payment_id')
      .notNull()
      .references(() => payments.id),
    type: text('type').notNull(),
    fromStatus: paymentStatus('from_status'),
    toStatus: paymentStatus('to_status'),
    note: text('note'),
    data: jsonb('data'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('payment_events_payment_idx').on(t.paymentId)],
);

export type User = typeof users.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type PaymentEvent = typeof paymentEvents.$inferSelect;
