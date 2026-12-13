import { z } from 'zod';

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const bool = z
  .enum(['true', 'false', '1', '0'])
  .default('false')
  .transform((v) => v === 'true' || v === '1');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGINS: z.string().default('http://localhost:8081'),

  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, error: 'DATABASE_URL must be a postgres:// URL' }),

  USDC_INR_RATE: z.coerce.number().positive().default(89.45),
  QUOTE_TTL_SECONDS: z.coerce.number().int().positive().default(600),

  UPI_TTL_SECONDS: z.coerce.number().int().positive().default(1800),

  // RPC Fast (or any Solana JSON-RPC). The URL may embed an API key: server-only.
  SOLANA_RPC_URL: z.url().default('https://api.devnet.solana.com'),
  /**
   * Backup RPCs, comma-separated, tried in order when the primary times out, rate-limits (429) or
   * returns 5xx. E.g. a Helius devnet URL. May embed keys: server-only, never logged.
   */
  SOLANA_RPC_FALLBACK_URLS: z
    .string()
    .default('')
    .transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean))
    .pipe(z.array(z.url())),
  /** Read-only mainnet RPC, used only to check for a Seeker Genesis Token (SGT exists on mainnet). */
  MAINNET_RPC_URL: z.url().default('https://api.mainnet-beta.solana.com'),
  SOLANA_NETWORK: z.enum(['devnet', 'mainnet-beta']).default('devnet'),
  // Circle's devnet USDC.
  USDC_MINT_ADDRESS: z.string().regex(BASE58).default('4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU'),
  USDC_DECIMALS: z.coerce.number().int().min(0).max(12).default(6),
  /** Public address that receives users' USDC. Not a key. */
  SOLANA_TREASURY_ADDRESS: z.string().regex(BASE58).optional(),
  SOLANA_CONFIRM_TIMEOUT_SECONDS: z.coerce.number().int().positive().default(90),

  /** Privy app ID: used to verify identity tokens (public JWKS, no secret needed). */
  PRIVY_APP_ID: z.string().optional(),

  /** Devnet swap desk keypair path. Server-only, never exposed. */
  SWAP_DESK_KEYPAIR_PATH: z.string().optional(),
  /** The desk secret key as a JSON byte array, for hosts without a file system (takes precedence over the path). */
  SWAP_DESK_KEYPAIR: z.string().optional(),
  /** Devnet airdrop funder (the permanent test wallet): a file path, or the key as a JSON byte array. */
  FAUCET_KEYPAIR_PATH: z.string().optional(),
  FAUCET_KEYPAIR: z.string().optional(),

  MESSAGING_PROVIDER: z.enum(['demo', 'whatsapp', 'sms', 'telegram']).default('telegram'),
  WHATSAPP_API_URL: z.string().optional(),
  WHATSAPP_API_TOKEN: z.string().optional(),
  SMS_PROVIDER: z.string().optional(),
  SMS_API_KEY: z.string().optional(),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_CHAT_ID: z.string().optional(),
  /** Payer to message when the app doesn't send one (demo only). */
  DEMO_PAYER_CONTACT: z.string().optional(),

  /** Fixed UPI settlement recipient. When set, all UPI links route to this VPA. */
  UPI_SETTLEMENT_VPA: z.string().optional(),
  UPI_SETTLEMENT_NAME: z.string().optional(),

  /** Settlement mode: operator (human confirms with screenshot) or demo (instant simulated). */
  UPI_SETTLEMENT_MODE: z.enum(['operator', 'demo']).optional(),
  /** Comma-separated Telegram chat IDs authorized to approve payments. */
  TELEGRAM_APPROVER_IDS: z.string().optional(),

  COINGECKO_API_KEY: z.string().min(1),
  COINGECKO_PLAN: z.enum(['demo', 'pro']).default('pro'),

  DEMO_MODE: bool,
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Print only which keys are wrong — never the values.
  console.error('[CONFIG] Invalid environment:\n' + z.prettifyError(parsed.error));
  process.exit(1);
}

const upiSettlementMode = parsed.data.UPI_SETTLEMENT_MODE ?? (parsed.data.DEMO_MODE ? 'demo' : 'operator');

const telegramApproverIds: string[] = parsed.data.TELEGRAM_APPROVER_IDS
  ? parsed.data.TELEGRAM_APPROVER_IDS.split(',').map((s) => s.trim()).filter(Boolean)
  : [];

if (telegramApproverIds.length === 0) {
  console.warn('[CONFIG] TELEGRAM_APPROVER_IDS is not set or empty: nobody can approve operator payments.');
}

export const env = {
  ...parsed.data,
  UPI_SETTLEMENT_MODE: upiSettlementMode,
  upiSettlementMode,
  TELEGRAM_APPROVER_IDS: parsed.data.TELEGRAM_APPROVER_IDS ?? '',
  telegramApproverIds,
};

/** Genesis hashes, so the backend can prove its RPC is on the network it claims. */
export const GENESIS_HASH = {
  devnet: 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG',
  'mainnet-beta': '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d',
} as const;
export type Env = typeof env;
