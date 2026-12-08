# G19 review (Claude, 8 Dec)

**Verdict: FIX** (4 small items + the phone check). Good work: the report was honest and specific, and the questions were the right ones.

## Checked and passing
- History intact: first commit `63d47f0` (tag `pre-hackathon`), and the template commit `73196ad` comes after it.
- No Coingecko key in `frontend/` or anywhere in `git log -p`.
- Rerun by Claude: backend **89/89**, frontend `tsc` + `expo lint` clean.
- `mwa.native.tsx`: reauthorize → authorize fallback, secure-store token, `WalletError` mapping. It sets `recentBlockhash`/`feePayer` **only when missing**, which keeps the desk's partial signature valid for pay-with-SOL. Keep it that way.
- Live: `/api/market/quote` for SOL (₹500 → 0.090121917 SOL, rounded up ✓), `/api/market/guard` for BONK ✓.

## Answers to your questions
1. **API URL:** keep the base as the **origin without `/api`**, because callers append `/api`. So the default is `https://solupi-seeker-api.vercel.app`.
2. **Template wiring:** yes. Copying the template's files as reference and building `mwa.native.tsx` directly on `transact` satisfies it. The README will name the template `expo-web3js-wallet` (solana-mobile CLI 0.6.0).

## FIX (do in this order, one commit each)
1. **API default:** in `frontend/src/config.ts`, when `EXPO_PUBLIC_API_URL` is unset, the default is `https://solupi-seeker-api.vercel.app` (keep the localhost/LAN logic only behind `__DEV__` **and** an explicit env value). Update `frontend/.env.example` to say so. Commit: `fix(app): default API is the hosted judge backend`.
2. **Bad input is a 400, not a 502:** `/api/market/quote` and `/guard` must validate `mint` as a base58 Solana address (32–44 chars, base58 alphabet; `new PublicKey()` in a try is fine). Invalid → `400 INVALID_MINT`. Keep 502 `MARKET_UNAVAILABLE` for real upstream failures. Add 2 tests. Commit: `fix(market): reject invalid mints with 400`.
3. **Guard booleans:** normalise `mintAuthority` / `freezeAuthority` to `boolean | null` (Coingecko sends `"yes"`/`"no"`; anything else → `null`), and `isHoneypot` to `boolean | null` (you already accept string or boolean). Update the zod schema, the response type and the tests. Commit: `fix(market): guard returns booleans`. Then redeploy to Vercel and paste the new guard output for USDC in the report.
4. **expo-doctor:** run `cd frontend && npx expo install --fix`, then `npx expo-doctor` must pass 21/21. Run `tsc`, lint and tests again. Commit: `chore(app): align Expo SDK 57 patch versions`.
5. **Phone check (Part B step 5):** run `adb devices`. If a device is listed, build the dev client (stop other servers first, `npx expo prebuild --platform android --clean`, restore the gradle caps, `cd android && ./gradlew assembleDebug`), install with `adb install -r`, and do Connect → approve in Fake Wallet → sign one devnet transaction. Screenshots go in `docs/proof/G19/`, plus the Solscan link. If no device is listed, leave it blocked.

Update `reports/G19_REPORT.md` (add a "Fix round 1" section), commit, push and stop.
