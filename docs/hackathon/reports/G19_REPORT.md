# G19 Report: Hackathon Day 1 (MWA + CoinGecko Proxy)

## Done
- ✅ **Part A — Setup & official template MWA wiring** (`73196ad`)
  - Ran `npm ci` in `frontend/` and `backend/`.
  - Scaffolded official template outside repo at `~/Desktop/sm-template/solupi-ref`:
    - **Template name:** `expo-web3js-wallet` (`gh:solana-mobile/templates/mobile/expo-web3js-wallet`)
    - **CLI version:** `solana-mobile@0.6.0`
    - **Template Expo version:** `~58.0.20` (our app remains on Expo SDK `~57.0.31`)
  - Template MWA files inspected & copied unchanged (with header comment) into `frontend/src/wallet/template/`:
    - `app-providers.tsx`
    - `auth-provider.tsx`
    - `wallet-ui-button-connect.tsx`
    - `wallet-ui-button-disconnect.tsx`
    - `use-transfer-sol.tsx`
  - Installed `@solana-mobile/mobile-wallet-adapter-protocol-web3js` (`^3.0.2`) and `@solana-mobile/mobile-wallet-adapter-protocol` (`^3.0.2`) in `frontend/` via `npx expo install` (no Expo SDK downgrade needed).
  - Set `android.package` to `app.solupi.seeker` in `frontend/app.json`. Excluded `src/wallet/template/**` from `frontend/tsconfig.json` and `frontend/eslint.config.js`.
- ✅ **Part B — MWA wallet implementation** (`7ee33f8`)
  - Updated `WalletKind` to `'demo' | 'mwa'` in `frontend/src/wallet/types.ts`.
  - Implemented `MwaWalletProvider` in `frontend/src/wallet/mwa.native.tsx` using `transact` from `@solana-mobile/mobile-wallet-adapter-protocol-web3js` and `expo-secure-store` for `auth_token` + base58 address persistence (`reauthorize` with fallback to fresh `authorize`, `deauthorize` on `signOut`/`reset`, `demo:<address>` identity token, and `WalletError` mapping).
  - Added web fallback `frontend/src/wallet/mwa.ts` and updated `frontend/src/wallet/WalletProvider.tsx` to select `mwa` on native Android dev builds and `demo` on web / Expo Go / iOS.
  - Updated `frontend/src/app/onboarding.tsx` so "Create wallet" reads "Connect wallet" when `wallet.kind === 'mwa'`.
- ✅ **Part C — CoinGecko proxy in backend** (`584b9b5`, `37b2b27`)
  - Added `COINGECKO_API_KEY=` and `COINGECKO_PLAN=pro` to `backend/.env.example` and validated them in `backend/src/config/env.ts`.
  - Created `backend/src/services/market/coingecko.ts` (`getInrPrice` with 20s cache and `/onchain/simple/...` USD × `usd-coin` INR fallback; `getGuard` with 60s cache; 4s timeout; zod validation; reusing `toMainnetMint` from `services/swap/jupiter.ts`).
  - Created `backend/src/routes/market.ts` (`GET /api/market/quote` rounding `tokenAmount` up at token decimals, `GET /api/market/guard`) and mounted `/api/market` in `backend/src/app.ts`.
  - Added 5 stubbed-fetch unit tests in `backend/test/market.test.ts`.
- ✅ **Part D — Vercel redeploy** (live at `https://solupi-seeker-api.vercel.app`)
  - Redeployed `backend/` with `vercel deploy --prod --yes` after Part C and after the `is_honeypot` schema fix (`37b2b27`).

## Proof
- **Screenshots:** None yet (phone check blocked — see below).
- **Frontend checks (`cd frontend && npx tsc --noEmit && npx expo lint && npm test`):**
  ```
  tsc --noEmit: exit 0
  expo lint: exit 0
  ✓ All 18 brand matching, UPI QR name extraction, personal QR and phone placeholder tests passed successfully!
  ```
- **Backend checks (`cd backend && npm run typecheck && npm test`):**
  ```
  tsc --noEmit: exit 0
  ℹ tests 89
  ℹ suites 24
  ℹ pass 89
  ℹ fail 0
  ```
- **Live Vercel endpoints:**
  ```
  $ curl -s "https://solupi-seeker-api.vercel.app/api/market/quote?mint=4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU&inr=100"
  {"mint":"4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU","inrPerToken":92.53,"usdPerToken":0.999675,"tokenAmount":1.080731,"source":"coingecko","lastUpdatedAt":1796724676,"attribution":"Price data by CoinGecko"}

  $ curl -s "https://solupi-seeker-api.vercel.app/api/market/guard?mint=4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU"
  {"gtScore":79.22077922077922,"mintAuthority":"yes","freezeAuthority":"yes","isHoneypot":null,"top10HolderPct":41.1415,"liquidityUsd":295867893.8774972,"volume24hUsd":598559890.004859,"attribution":"Price data by CoinGecko"}
  ```
- **Security & git history checks:**
  - `grep -rniE "coingecko_api_key|x-cg-(demo|pro)-api-key|CG-[A-Za-z0-9]{10,}" frontend/src/ frontend/app.json frontend/package.json` → no matches.
  - `git log --oneline -n 6` → `63d47f0` (`pre-hackathon`) intact; no history rewritten.

## Not done / blocked
- ❌ **Part B step 5 — Phone check (Connect → Fake Wallet approve → devnet sign + screenshots):** Blocked because no Android device is connected (`adb devices` returned `List of devices attached` with no devices). Needs a connected device with Fake Wallet installed and a local `expo prebuild` + Gradle build (remembering to restore `android/gradle.properties` caps).
- ❌ **`npx -y expo-doctor`:** 20/21 checks passed; 1 check failed due to pre-existing SDK 57 patch-version mismatches (`expo 57.0.31` vs `~57.0.34`, `expo-constants`, `expo-dev-client`, `expo-image-picker`, `expo-linking`, `expo-router`, `expo-splash-screen`). Left untouched to avoid unrelated dependency churn.
- ❌ **Web `npx expo start` → `w` & live end-to-end devnet payment against Vercel:** Not run in this session.

## Questions for Claude
1. In `frontend/src/api/client.ts` and `frontend/src/lib/remoteLogger.ts`, callers append `/api` to `getApiUrl()` (e.g. `${getApiUrl()}/api${path}`), and `normalizeServerUrl` in `apiUrl.ts` strips a trailing `/api`. Part D's note says "set the default API base in `frontend/src/lib/apiUrl.ts` to `https://solupi-seeker-api.vercel.app/api`" — should `API_URL` in `frontend/src/config.ts` / `frontend/.env` remain the origin `https://solupi-seeker-api.vercel.app` (without `/api`) so callers don't hit `/api/api/...`?
2. `expo-web3js-wallet` uses `@wallet-ui/react-native-web3js` (`^4.4.1`) as a thin wrapper around `@solana-mobile/mobile-wallet-adapter-protocol-web3js` (`^3.0.2`). We copied the template's `@wallet-ui` files into `src/wallet/template/` as reference and implemented `mwa.native.tsx` directly with `@solana-mobile/mobile-wallet-adapter-protocol-web3js` (`transact`) as Part B specified. Confirm this satisfies the template-wiring check.

## Fix round 1
- ✅ **1. Hosted API default (`fafa2ab`):** Updated `frontend/src/config.ts` so `API_URL` defaults to `https://solupi-seeker-api.vercel.app` when `EXPO_PUBLIC_API_URL` is unset; localhost/LAN URLs are only used when `__DEV__` and `EXPO_PUBLIC_USE_LOCAL_API=true`. Updated `frontend/.env.example`.
- ✅ **2. Invalid mint validation (`a33df0d`):** Added base58 + `PublicKey` validation on `/api/market/quote` and `/api/market/guard` in `backend/src/routes/market.ts` returning `400 INVALID_MINT` before touching CoinGecko, plus 2 unit tests in `backend/test/market.test.ts`.
- ✅ **3. Guard booleans (`aba9196`) + Vercel redeploy:** Normalised `mintAuthority`, `freezeAuthority`, and `isHoneypot` to `boolean | null` in `backend/src/services/market/coingecko.ts`, added unit test in `backend/test/market.test.ts`, and redeployed `backend/` to `https://solupi-seeker-api.vercel.app`.
  - Backend checks (`cd backend && npm run typecheck && npm test`): `tsc --noEmit` exit 0; **92/92** tests pass (24 suites).
  - Live `/api/market/guard` for USDC:
    ```json
    {"gtScore":79.22077922077922,"mintAuthority":true,"freezeAuthority":true,"isHoneypot":null,"top10HolderPct":41.1415,"liquidityUsd":296120546.85935915,"volume24hUsd":599400266.663524,"attribution":"Price data by CoinGecko"}
    ```
  - Live `/api/market/quote?mint=not-a-mint&inr=100`: `HTTP 400`, `{"error":{"code":"INVALID_MINT","message":"Invalid Solana mint address"}}`.
- ✅ **4. Expo SDK 57 alignment (`8f1a808`):** Ran `cd frontend && npx expo install --fix`.
  - `npx -y expo-doctor`: `21/21 checks passed. No issues detected!`
  - `npx tsc --noEmit`: exit 0
  - `npx expo lint`: exit 0
  - `npm test`: `18/18` passed
- ❌ **5. Phone check:** Blocked — `/opt/homebrew/share/android-commandlinetools/platform-tools/adb devices` returned `List of devices attached` (no device connected).

## Fix round 2: phone check on CI APK
- ✅ **Built & verified CI release APK (`48040486163`):** `solupi-seeker-v1.0.0.apk` (55M, `CN=SolUPI Seeker, O=SolUPI, C=IN`).
- ✅ **Installed on phone (`10.7.12.203:35981`):** `adb -s 10.7.12.203:35981 install -r` succeeded (`Success`).
- ❌ **Interactive Connect → Fake Wallet approve → devnet sign:** Blocked because the phone (`10.7.12.203:35981`, realme RMX3381) is on the lockscreen (`Keyguard showing=true`, PIN/biometric protected). Captured lockscreen screenshot at `docs/proof/G19/01_fake_wallet.png`. Once the phone is unlocked, `app.solupi.seeker` and `com.solana.mobilewalletadapter.fakewallet` are both installed and ready to tap through.
