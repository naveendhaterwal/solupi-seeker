# SolUPI backend

Express + TypeScript + Drizzle (Neon Postgres). The backend is the source of truth for every payment's state.

## Run

```bash
cp .env.example .env          # set DATABASE_URL (Neon or local Postgres)
npm install
npm run db:migrate            # apply drizzle/ migrations
npm run dev                   # http://localhost:4000
```

Schema change → edit `src/db/schema.ts`, then `npm run db:generate` and `npm run db:migrate`.

## API

| Method | Path | |
|---|---|---|
| GET | `/health` | DB ping, network, messaging provider, demo flag |
| GET | `/api/config` | Public chain config for the app (network, USDC mint, rate). No RPC URL |
| POST | `/api/auth/session` | `Authorization: Bearer <Privy identity token>`: links Google identity → wallet address (verified against Privy JWKS) |
| POST | `/api/payments` | Create a payment; the server prices the USDC quote and returns `transfer` (mint, base-unit amount, treasury, memo) |
| GET | `/api/payments?wallet=<address>` | A wallet's real payment history, newest first (max 50). Excludes payments that never moved money (`CREATED`, `EXPIRED`, `CANCELLED`) |
| GET | `/api/payments/:id` | Current state (poll this). Includes `events` when `DEMO_MODE=true` |
| POST | `/api/payments/:id/solana` | `{ signature }`: starts **server-side** verification. Idempotent |
| POST | `/api/payments/:id/events` | App-reported wallet milestones (recorded, never trusted for status) |
| POST | `/api/payments/:id/retry` | Re-run UPI link / message after `UPI_LINK_FAILED` / `MESSAGE_FAILED` |
| POST | `/api/payments/:id/cancel` | Only allowed before any USDC is sent |
| POST | `/api/payments/:id/demo/confirm-upi` | **DEMO_MODE only.** Simulated payer approval, recorded as `upiConfirmationSource: demo` |

## Solana verification

`services/solana/verify.ts` (pure, unit-tested) accepts a transaction only if it succeeded, moved **exactly** the quoted
base units of `USDC_MINT_ADDRESS` from the payment's wallet (which signed) to `SOLANA_TREASURY_ADDRESS`, and carries the
payment ID as a memo, so a transfer can't be replayed for another payment. Signatures are unique across payments. The RPC's
genesis hash is checked against `SOLANA_NETWORK`. Verification uses `confirmed` commitment.

```bash
npm test                         # verifier, base units, UPI link, state machine
npm run test:devnet -- setup     # throwaway devnet keys + a 6-decimal test mint (needs devnet SOL)
npm run test:devnet -- run       # real transfers: happy path, idempotency, 6 rejection cases
```

### Permanent devnet test wallet

Used to fund wallets for every manual or automated test. The key lives **outside the repo** at `~/.config/solupi/devnet-test-wallet.json` (mode 600). The script refuses any non-devnet RPC.

```bash
npm run wallet:devnet                                    # create once, show address + balances
npm run wallet:devnet -- send <address> sol 0.05
npm run wallet:devnet -- send <address> usdc 2
```

Address: `EgCTdjrwEDfkwv6jKezKb88BgHtqnrp2gQABm6gmosqA`. The user tops it up from the faucets.

```bash
curl -X POST localhost:4000/api/payments -H 'content-type: application/json' -d '{
  "merchantName": "SolUPI Cafe", "merchantUpi": "merchant@upi", "inrAmount": 1000,
  "payerContact": "+919876543210", "walletAddress": "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJos92Lm"
}'
```

## Payment state machine

`src/services/payment/stateMachine.ts` lists every legal move; `paymentStateService.transition()` is the only
code that changes `status` (row lock + audit row in `payment_events`, one transaction).

```
CREATED → SOLANA_PENDING → SOLANA_CONFIRMED → UPI_LINK_CREATED → MESSAGE_SENT → WAITING_FOR_UPI → UPI_CONFIRMED → COMPLETED
CREATED → EXPIRED | CANCELLED        SOLANA_PENDING → SOLANA_FAILED
SOLANA_CONFIRMED → UPI_LINK_FAILED → (retry) UPI_LINK_CREATED
UPI_LINK_CREATED → MESSAGE_FAILED → (retry) MESSAGE_SENT
WAITING_FOR_UPI → UPI_FAILED | UPI_EXPIRED
```

## Layout

```
src/
  config/env.ts            zod-validated env (fails fast, never prints values)
  db/                      schema + client
  routes/ controllers/     HTTP only: validate, call a service, shape the response
  services/payment/        state machine, transitions, create/get/cancel, DTO
  services/quote/          ₹ → USDC pricing behind a RateProvider
  services/solana/         RPC provider (swap RPC Fast in via SOLANA_RPC_URL), verifier, confirmation monitor
  services/upi/            NPCI upi://pay link
  services/messaging/      demo | whatsapp | sms providers (MESSAGING_PROVIDER)
  services/auth/           Privy identity-token verification
  services/payment/orchestrator.ts   signature → verify → UPI link → message → WAITING_FOR_UPI
  middleware/ utils/       errors, request log, tagged logger, IDs
```
