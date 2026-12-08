# G20: Day 2: pay with any token, priced by Coingecko (P0)

_Antigravity · Gemini 4 Hydrogen (Medium). Read `docs/hackathon/ANTIGRAVITY.md` first. Steps in order; respect every **STOP** rule._

**Done means:** on the phone, scan a UPI QR → pick **SOL** or a **devnet test token** → see the ₹ price from Coingecko with a 120 s quote → sign in the wallet → the payment reaches `COMPLETED` (DEMO approve) **against the Vercel API**.

---

## Part A: fix a serverless bug first (backend)

**The bug (Claude found it on 8 Dec):** `backend/src/services/swap/desk.ts` keeps quotes in memory (`quotesMap` line ~88, `solPaymentsMap` line ~430). `solanaService.ts` (`transferInstructions`, `expectedTransfer`) and `payment/dto.ts` read them back on **later requests**. On Vercel a later request can run on another instance with an empty Map, so verification falls back to "expect USDC" and **rejects** a SOL payment.

1. In `backend/src/db/schema.ts`, add a table:
   ```ts
   export const deskQuotes = pgTable('desk_quotes', {
     id: text('id').primaryKey(),             // quoteId, or the paymentId for pay-with-token
     kind: text('kind').notNull(),            // 'swap' | 'pay'
     paymentId: text('payment_id'),
     data: jsonb('data').notNull(),           // the object the Map held; bigint → string
     expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
     createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
   }, (t) => [index('desk_quotes_payment_idx').on(t.paymentId)]);
   ```
2. Run `cd backend && npm run db:generate`. **Read the generated SQL** (`drizzle/0004_*.sql`): it must only *create* `desk_quotes` and its index. **STOP rule:** if it drops or alters anything else, don't migrate; report it. Then run `npm run db:migrate`.
3. Replace both Maps with async functions over `desk_quotes`: `storeQuote`, `getStoredQuote`, `storeSolPayment`, `getSolPayment`. Expired rows count as missing. Convert bigint fields to strings when storing and back when reading.
4. Update every caller to `await`: `payment/dto.ts`, `solana/solanaService.ts` (`transferInstructions`, `expectedTransfer`), and `routes/swap.ts`. Run `npx tsc --noEmit` until clean.
5. Test `backend/test/deskQuotes.test.ts`: a stored pay quote is read back with the same bigint values, and an expired one returns `undefined`. Stub the DB layer the way the existing tests do (see `test/swap.test.ts`).
6. Commit: `fix(desk): persist quotes in Postgres so serverless instances share them`.

## Part B: Coingecko prices the desk; more tokens (backend)

1. **Pricing:** in `desk.ts`, the SOL amount comes from a Jupiter quote. Change it to: `tokenAmount = usdcAmount ÷ usdPerToken × (1 + DESK_FEE)`, rounded **up** at the token's decimals. `usdPerToken` comes from the Coingecko service built in G19 (`services/market/coingecko.ts`). Keep the 0.5 % fee constant as it is. Leave `getQuote` in `jupiter.ts` with a comment: "production routing; devnet pricing uses Coingecko".
2. **Test tokens (devnet stand-ins):** write `backend/scripts/create-test-tokens.ts`, which creates 3 devnet SPL mints (6 decimals; mint authority = the faucet keypair, loaded the same way `services/faucet/faucet.ts` loads it):

   | Symbol shown | Label shown in app | Priced as (mainnet mint) |
   |---|---|---|
   | BONK | devnet test token · priced as BONK | `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263` |
   | JUP | devnet test token · priced as JUP | `JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN` |
   | SKR | devnet test token · priced as SKR | `SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3` (Coingecko id `seeker`) |

   - Run the script once and save the 3 devnet mint addresses in `backend/src/services/market/testTokens.ts`, as a list `{ devnetMint, mainnetMint, symbol, label, decimals }`.
   - Add them to the devnet→mainnet map in `jupiter.ts`.
   - **Before using them, call Coingecko once per mainnet mint** to confirm a price comes back. If one doesn't, drop that token and say so.
3. **Pay with an SPL token** (generalise `buildPayWithSolTx` → `buildPayWithTokenTx(mint)`). It's one atomic transaction:
   1. user's token → desk (create the desk's ATA idempotently; the user pays its rent);
   2. desk USDC → treasury (exact `usdcAmount`);
   3. memo = payment ID.

   The desk partially signs and `feePayer` = user. Keep the SOL path working.
4. **Verify the new shape:** in `solanaService.ts`, `expectedTransfer` must accept the token leg (user → desk, ≥ the quoted base units, same mint), the USDC leg (desk → treasury, exact) and the memo. Add tests for: a correct token payment passes; a short token amount is rejected; a wrong mint is rejected.
5. **Faucet:** `/api/faucet` also drops **1,000 of each test token** (same 60 s cooldown). The faucet stays devnet-only.
6. **Desk float:** check the desk's devnet USDC balance. If it's under 20 USDC, write the exact top-up command in the report. The owner runs it; don't move funds yourself.
7. `npm test` passes. Commit: `feat(desk): pay with SOL or devnet test tokens, priced by Coingecko`. Then deploy: `vercel deploy --prod --yes`.

## Part C: the app (frontend)

1. **Token picker** (the existing *Pay with* sheet on `src/app/pay/confirm.tsx`): list USDC, SOL and the test tokens the wallet holds. Each row shows symbol, the label above (for test tokens), balance and its ₹ value from `/api/market/quote`. Hide tokens whose balance can't cover the payment, or show them disabled with "Not enough".
2. **Quote lock:** on Confirm, show the token amount, the rate, **"Price data by CoinGecko"** next to the rate (attribution rule), and a **120 s countdown** ("Price locked · 1:42"). At 0 the primary button becomes **"Refresh price"**. Never let a user sign an expired quote. Use the existing `Swap` motion for the number change.
3. **Judge mode label:** on the waiting-for-UPI screen in DEMO mode, the approve button text is **"Simulate merchant payout (DEMO)"**, and a one-line note under it says *"Judge mode: no real rupees move."*
4. **API default:** the app talks to `https://solupi-seeker-api.vercel.app/api` by default (set in G19); confirm it.
5. Run `npx tsc --noEmit && npx expo lint`, plus the tokens grep from `RULES.md` (prints nothing). Commit: `feat(pay): any-token picker with Coingecko quote lock`.

## Part D: end-to-end on the phone, against Vercel
If `adb devices` lists the phone (Fake Wallet installed), take screenshots at every step into `docs/proof/G20/`:
1. Faucet → wallet gets SOL and test tokens.
2. Scan a UPI QR (any test QR, e.g. one generated for `upi://pay?pa=test@ybl&pn=Test%20Shop&am=50`) → ₹50.
3. Pay with **SOL** → sign → Solscan link → DEMO payout → **COMPLETED**.
4. Repeat with **test BONK**.

Paste both payment IDs and both Solscan links in the report. If no phone is connected, mark Part D blocked and stop.

## Verify (Claude)
- [ ] `drizzle/0004_*.sql` only creates `desk_quotes`; the migration ran.
- [ ] `grep -n "new Map" backend/src/services/swap/desk.ts` prints nothing.
- [ ] Backend tests: all old ones plus the new desk-quote and token-verification tests pass.
- [ ] `/api/market/quote` for each test-token devnet mint returns a real Coingecko price.
- [ ] Two completed devnet payments (SOL and test BONK) on Vercel, with Solscan links that show the 3 legs + memo.
- [ ] Confirm-screen screenshots show the attribution text and the countdown. An expired quote shows "Refresh price".
- [ ] No hex/rgba/font literals outside `src/theme/`.
