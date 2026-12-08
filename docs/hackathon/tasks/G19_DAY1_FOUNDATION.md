# G19: Hackathon Day 1: Mobile Wallet Adapter + Coingecko proxy (P0)

_Written for Antigravity · **Hydron, medium effort**. Do the steps **in order**. Don't skip a **STOP** rule. If a step fails twice, stop and write what you saw in `docs/hackathon/reports/G19_REPORT.md` (see `docs/hackathon/ANTIGRAVITY.md`)._

**Work in `~/Desktop/solupi-seeker`** (GitHub: `naveendhaterwal/solupi-seeker`, private). **Not** in `~/Desktop/SolUpi`. That folder is the old project and stays as it is.

**Why:** the Long Tail · Seeker track requires (1) connect and sign through **Mobile Wallet Adapter (MWA)** and (2) Coingecko data from a backend proxy, so **no API key is ever in the APK**. It also asks you to start from the official Solana Mobile template, so we take the template's MWA wiring into our app (decision D4, revised 8 Dec). Background: `docs/hackathon/MASTER_PLAN.md`.

**Done means:** on the phone, the app connects to a wallet through MWA and signs a devnet transaction, and the backend answers `/api/market/quote` and `/api/market/guard` with real Coingecko data.

## Already done (8 Dec, by Claude)
- Repo created and pushed. Commit `63d47f0`, tag **`pre-hackathon`** = the SolUPI app (`frontend/`) and backend (`backend/`) as they were before 1 Dec. **Never rewrite or squash this commit.** It's how judges see what's new.
- Real phone number, name and Telegram ID in test fixtures replaced with fake ones. App tests 18/18 and backend tests 84/84 pass.
- `backend/.env` and `frontend/.env` are present locally and **git-ignored**. `backend/.env` already holds the hackathon **Analyst** key: `COINGECKO_API_KEY` with `COINGECKO_PLAN=pro`. Never print it, log it or copy it anywhere else.
- Coingecko probe (Analyst key): `/ping` OK. `/onchain/networks/solana/tokens/<mint>/info` returns 200. `/onchain/simple/.../token_price` **ignores `vs_currencies` and returns USD only**, so the onchain fallback must convert USD → INR.

## Owner only (Antigravity must not do these)
1. Hosting (D1): create a Fly.io or Koyeb account. Hosting can move to Day 2 morning.
2. Install **Fake Wallet** on the phone, from the official `solana-mobile/mobile-wallet-adapter` GitHub releases only.
3. Let git push to GitHub: run `gh auth setup-git` once in a terminal.

---

## Part A: setup and the official template's MWA wiring

1. Install dependencies:
   ```bash
   cd ~/Desktop/solupi-seeker/frontend && npm ci
   cd ~/Desktop/solupi-seeker/backend && npm ci
   ```
2. Scaffold the official template **outside the repo**. It's a reference only and must not be committed:
   ```bash
   mkdir -p ~/Desktop/sm-template && cd ~/Desktop/sm-template && npx solana-mobile@latest create
   ```
   Pick the **Expo / React Native** template. In the report, record the template's name, its CLI version and its `expo` version.
3. Find the template's MWA code: the provider/hook that calls `transact(...)`, plus its `app.json` / plugin settings and the MWA packages in its `package.json`. List those files in the report.
4. Install the same MWA packages into **our** app with `npx expo install <pkg>`. Never use plain `npm i`. **STOP rule:** if they need an Expo SDK other than our **57**, stop and report. Don't downgrade.
5. Copy the template's MWA files into `frontend/src/wallet/template/` unchanged, with a header comment naming the template and CLI version.
6. Commit: `feat(wallet): add MWA wiring from the official solana-mobile template`.
7. Android config: set `android.package` to **`app.solupi.seeker`** in `frontend/app.json` (a new ID, so it installs beside the old SolUPI build). After `expo prebuild`, restore the caps in `android/gradle.properties`: `org.gradle.workers.max=2`, `-Xmx2048m`, `org.gradle.parallel=false`, `reactNativeArchitectures=arm64-v8a`. Stop Metro, the backend and any website servers before a Gradle build (the Mac has 8 GB RAM).

## Part B: MWA wallet (replaces the burner key)

All paths below are inside `frontend/`. **The seam:** every screen talks only to the `WalletService` interface in `src/wallet/types.ts`. Add a new implementation and **don't change any screen**.

1. In `src/wallet/types.ts`, change `WalletKind` to `'demo' | 'mwa'`.
2. Create `src/wallet/mwa.native.tsx`, implementing `WalletService` with `@solana-mobile/mobile-wallet-adapter-protocol-web3js` (`transact`). Follow the template code in `src/wallet/template/`, which shows the working call shapes:
   - `openWallet()` → `transact(w => w.authorize({ chain: 'solana:devnet', identity: { name: 'SolUPI', uri: 'https://sol-upi-v3.vercel.app', icon: 'favicon.ico' } }))`. Save `auth_token` and the base58 address in `expo-secure-store`.
   - Next time, pass the saved `auth_token` to `reauthorize`/`authorize` so the user isn't asked again. If it's rejected, clear it and authorize fresh.
   - `signAndSendTransaction(tx, connection)` → set `recentBlockhash` and `feePayer`, then `w.signAndSendTransactions({ transactions: [tx] })`. Return the base58 signature.
   - `signOut()` → `w.deauthorize({ auth_token })`, then clear secure-store.
   - `reset()` → same as `signOut()` (MWA never holds keys in SolUPI).
   - `getIdentityToken()` → keep the existing **`demo:<address>`** scheme (accepted while `DEMO_MODE=true`, which is judge mode, D2). Sign-In-With-Solana is a stretch goal for later, not today.
   - `hasLocalWallet` → `true` if a saved `auth_token` exists.
   - Map errors to `WalletError`: user declined → `SIGN_IN_FAILED`, no wallet app installed → `WALLET_UNAVAILABLE`, send failure → `TRANSACTION_FAILED`.
3. Select the provider in `src/wallet/WalletProvider.tsx`: **native Android → `mwa`**, web/Expo Go → `demo` (keep web working). Native-only imports go only in `*.native.tsx` files.
4. Onboarding copy: "Create wallet" becomes **"Connect wallet"** on Android. Use the existing `Button` component, no new styles, tokens only.
5. **Phone check (STOP rule):** build a dev client, install it over adb, then Connect → approve in Fake Wallet → make a small devnet payment so the wallet signs. Take a screenshot before every tap: `adb exec-out screencap -p > ~/Desktop/solupi-seeker/docs/proof/G19/<step>.png`. If connect or sign fails, stop and report. Nothing else matters today.
6. Commit: `feat(wallet): Mobile Wallet Adapter signing on devnet`.

## Part C: Coingecko proxy in the backend

The backend is already in the repo. Add `COINGECKO_API_KEY=` and `COINGECKO_PLAN=pro` (no real value) to `backend/.env.example`.

1. **Env** (`backend/src/config/env.ts`): add `COINGECKO_API_KEY: z.string().min(1)` and `COINGECKO_PLAN: z.enum(['demo','pro']).default('pro')`.
2. **Service** `backend/src/services/market/coingecko.ts`:
   - Base URL: demo → `https://api.coingecko.com/api/v3`, header `x-cg-demo-api-key`. Pro → `https://pro-api.coingecko.com/api/v3`, header `x-cg-pro-api-key`.
   - `getInrPrice(mainnetMint)` → `GET /simple/token_price/solana?contract_addresses=<mint>&vs_currencies=inr,usd&include_last_updated_at=true`. Claude checked on 8 Dec: USDC returns `inr` directly (₹92.71).
   - **Fallback** if the mint isn't listed (empty `{}`): `GET /onchain/simple/networks/solana/token_price/<mint>` (returns **USD only**, checked 8 Dec) × USDC→INR from `/simple/price?ids=usd-coin&vs_currencies=inr`. Return `source: 'onchain'` so the UI can say it.
   - `getGuard(mainnetMint)` → `GET /onchain/networks/solana/tokens/<mint>/info` and `GET /onchain/networks/solana/tokens/<mint>?include=top_pools`. Return only `{ gtScore, mintAuthority, freezeAuthority, isHoneypot, top10HolderPct, liquidityUsd, volume24hUsd }`. Use `null` for anything missing and never invent a value.
   - **Cache in memory:** price 20 s, guard 60 s (a `Map` with expiry is enough). 4 s timeout. Validate responses with zod, like `services/swap/jupiter.ts` does.
   - **Devnet mints:** reuse the devnet→mainnet mint map in `services/swap/jupiter.ts` (export it; don't copy it).
3. **Routes** `backend/src/routes/market.ts`, mounted at `/api/market` in `app.ts`:
   - `GET /api/market/quote?mint=<mint>&inr=<amount>` → `{ mint, inrPerToken, usdPerToken, tokenAmount, source, lastUpdatedAt, attribution: 'Price data by CoinGecko' }`. Round `tokenAmount` **up** at the token's decimals (same rule as the decisions log: we always collect enough to cover the ₹).
   - `GET /api/market/guard?mint=<mint>` → the guard object above, plus `attribution`.
4. **Tests** `backend/test/market.test.ts`, with no real network (stub `fetch`):
   - Listed token returns INR directly.
   - Unlisted token uses the onchain fallback and says `source: 'onchain'`.
   - The second call within 20 s doesn't call `fetch` again (cache).
   - Coingecko down → HTTP 502 `MARKET_UNAVAILABLE`, not a crash.
   - `tokenAmount` rounds up.
5. Commit: `feat(market): Coingecko quote and spend-guard proxy`.

## Part D: hosting: ✅ done by Claude (8 Dec)
- Live API: **`https://solupi-seeker-api.vercel.app`** (`/health` reports DB up and devnet). It's the Vercel project `solupi-seeker-api`; deploy from `backend/` with `vercel deploy --prod --yes`.
- After Part C, **redeploy** so the new `/api/market/*` routes go live. Env vars are already set on Vercel (Coingecko key included). Never add keys to `vercel.json` or the repo.
- Point the app at it: set the default API base in `frontend/src/lib/apiUrl.ts` to `https://solupi-seeker-api.vercel.app/api`. Keep **Profile → Server** working for the local tunnel.
- **Serverless rules (don't break these):** never start work with `void somePromise` that must outlive the response; use `background(promise, label)` from `backend/src/utils/background.ts`. Only write files under `os.tmpdir()`. Keep `export default createApp()` at the end of `backend/src/app.ts`.

---

## Don't
- Don't put `COINGECKO_API_KEY` or any key in `frontend/`, in an `EXPO_PUBLIC_*` variable, or in git.
- Don't change screen layouts or add components today. Day 1 is plumbing.
- Don't run Prettier with default settings. Don't commit to the old `~/Desktop/SolUpi` folder.
- Don't touch the Telegram operator flow (judge mode is Day 2).

## Verify (Claude)
- [ ] The report records the template name, CLI version and Expo version, and lists the template files copied.
- [ ] `git log` still starts at `63d47f0` (tag `pre-hackathon`). The template commit comes after it, and no history was rewritten.
- [ ] Phone screenshots: Connect → Fake Wallet approve → sign → a devnet signature that opens on Solscan.
- [ ] `cd frontend && npx tsc --noEmit && npx expo lint && npx expo-doctor` are clean.
- [ ] `grep -rniE "coingecko_api_key|x-cg-(demo|pro)-api-key|CG-[A-Za-z0-9]{10,}" frontend/` prints nothing. `git log -p | grep -i "CG-"` prints nothing.
- [ ] `cd backend && npm test` passes: 84 existing tests plus the 5 new market tests. `cd frontend && npm test` still passes 18/18.
- [ ] `curl "<api>/api/market/quote?mint=<devnet USDC>&inr=100"` returns ≈ 1.08 USDC with the attribution string.
- [ ] Web still opens with the DEMO wallet (`npx expo start` → `w`).
- [ ] **A full devnet payment completes against the Vercel API** (scan → sign → `SOLANA_CONFIRMED` → `WAITING_FOR_UPI` → DEMO approve → `COMPLETED`). This proves the background monitor survives on serverless. Not yet tested live.
