# G21: Day 3: Spend Guard + Seeker perks (P0 / P1)

_Antigravity · Gemini 4 Hydrogen (Medium). Read `docs/hackathon/ANTIGRAVITY.md` first._

**Done means:** before signing, the Confirm screen shows a green / amber / red **Spend Guard** computed from Coingecko data, and red blocks payment with a plain reason. Seeker owners see a badge, SKR pays 0 % desk fee, judges can get test funds in one tap, and the app has a "Scan & Pay" shortcut.

**If the day runs short, cut in this order:** shortcut (Part E) → SGT badge (Part C). Never cut Part A or B.

---

## Part A: guard verdict on the backend (testable, one place)

1. Create `backend/src/services/market/guardRules.ts` with one exported config object and one pure function:
   ```ts
   export const GUARD_RULES = {
     minLiquidityMultiple: 10,   // pool liquidity (USD) must be ≥ 10× the payment (USD)
     redGtScoreBelow: 20,
     amberGtScoreBelow: 50,
     amberTop10HolderPct: 50,
   } as const;
   export type GuardLevel = 'green' | 'amber' | 'red' | 'unknown';
   export function judge(guard: GuardData, paymentUsd: number): { level: GuardLevel; reasons: string[] }
   ```
2. Rules, in this order (the reasons are plain English; the UI shows them as written):
   - **red:** `isHoneypot === true` → "This token can be bought but not sold." Or liquidity < `minLiquidityMultiple` × payment → "Too little trading to swap this amount safely." Or `gtScore < redGtScoreBelow` → "Coingecko rates this token as very risky."
   - **amber:** `mintAuthority` set → "The issuer can create more of this token." `freezeAuthority` set **and** the token isn't verified → "The issuer can freeze this token." `top10HolderPct > amberTop10HolderPct` → "A few wallets hold most of the supply." `gtScore < amberGtScoreBelow` → "Coingecko gives this token a low score."
   - **green:** nothing above applies.
   - **unknown:** Coingecko returned no data → "No safety data. Pay with care." (amber colour, doesn't block).
   - USDC and SOL are **always green** (well-known; their freeze authority is expected). Hard-code that allow-list by mainnet mint, with a comment.
3. `/api/market/guard?mint=&usd=` returns `{ ...guardData, level, reasons, attribution }`.
4. Tests `backend/test/guardRules.test.ts`: one test per rule, plus the USDC allow-list and the unknown case. Pure function, no network.
5. Commit: `feat(guard): Spend Guard verdict from Coingecko token data`.

## Part B: Spend Guard in the app

1. On Confirm, under the token row: a compact **Spend Guard** row showing a status icon + word (`Safe to spend` / `Check before paying` / `Blocked` / `No safety data`) using the `status.*` tokens (text uses `status.*.fg`, never `.accent`). Tapping it opens a sheet listing `reasons` and the raw facts (liquidity, top-10 %, score) with **"Data by CoinGecko"**.
2. **red** disables the Pay button and changes its label to **"Pick another token"**. **amber** needs no extra tap; it just shows.
3. Reuse existing components (`BottomSheet`, list rows, status pill). No new colours. `accessibilityLabel` states the level and the first reason.
4. Proof: screenshot a green token (USDC), and force a red one by calling the guard for a known honeypot / tiny-liquidity mainnet token mapped in a dev-only build flag. If you can't find one, unit-render the red state on the `/dev/states` gallery instead and screenshot that.

## Part C: Seeker Genesis Token (SGT) badge

1. Find the official way to check for SGT in the Solana Mobile docs (docs.solanamobile.com, "Seeker Genesis Token"). Write the method and any addresses in the report **with the doc link**. Don't guess addresses.
2. Backend `GET /api/seeker/sgt?address=` checks **mainnet** (read-only; new env `MAINNET_RPC_URL`, default `https://api.mainnet-beta.solana.com`; add it to `.env.example` and Vercel) and returns `{ hasSgt: boolean }`. Cache 10 min in Postgres or not at all (no in-memory cache).
3. App: if `hasSgt`, show a small **"Seeker"** badge on Profile and on Confirm. No badge, no error, when false.

## Part D: SKR pays no desk fee + test funds button

1. Desk fee is `0` when the pay token's mainnet mint is SKR (`SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3`), and Confirm shows **"Seeker perk: 0 % fee with SKR"**. Add a backend test.
2. On the Wallet tab, when the network is devnet and SOL < 0.05 or no test tokens: a **"Get test funds"** button that calls `POST /api/faucet`, with haptic feedback and a success toast. Respect the 60 s cooldown message from the API.

## Part E: "Scan & Pay" shortcut + haptics
1. App shortcut (long-press the app icon → "Scan & Pay", which opens the scanner). Try `npx expo install expo-quick-actions`. **STOP rule:** if it isn't compatible with SDK 57, or it needs a config plugin that breaks prebuild, skip Part E.1 and say so.
2. Haptics (`expo-haptics`, already installed): success notification on QR detected, on quote locked, and on payment completed. Respect reduce-motion settings the way `src/theme/motion.ts` does.

## Verify (Claude)
- [ ] `guardRules.test.ts` covers every rule. All backend tests pass.
- [ ] Screenshots: green, amber or unknown, and red (Pay disabled, "Pick another token").
- [ ] Report links the Solana Mobile doc used for SGT. Endpoint returns `false` for a random address.
- [ ] SKR payment shows "0 % fee", and the desk fee in the stored quote is 0.
- [ ] "Get test funds" works on a fresh wallet. Cooldown message shown on a second tap.
- [ ] Typecheck, lint, tokens grep clean. Deployed to Vercel.
