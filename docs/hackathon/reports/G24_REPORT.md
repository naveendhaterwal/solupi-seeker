# G22 Parts C/D + G24: judge dry run and submission package

_8 December 2026 · Claude (decision and verification layer, implementing at the owner's request)._

## Result

**PASS after fixes.** The full README judge path ran on a real phone (realme RMX3381, Android 13) with a fresh install of the CI release APK and Fake Wallet, on devnet. Screenshots: `docs/proof/G24/`.

Payment `SP-EKTXU93B`, devnet signature `21mxjUVsc9PmvigdgFvMaK1MN8QmktxrRTqTUJKyr8vdGBNUmc2xHtUCSaXmiu7jY6oTzbDv9ySY2QEi9NzAofAC`, read straight from devnet: no error; 296,210.526316 test BONK → desk; 0.56 USDC → treasury; memo `SP-EKTXU93B`. Backend status `COMPLETED`.

## Timings (judge path, release candidate `9d71295`)

| Step | Time |
|---|---|
| `adb install` (57.7 MB) | 16 s |
| Connect wallet → Fake Wallet authorize sheet | ~3 s |
| Get test funds → balances shown | ~13 s |
| Upload QR → "QR detected" sheet | ~4 s after Done |
| Confirm with BONK quote and Spend Guard | ~5 s |
| Approve → Fake Wallet sign screen | **~40 s** (stumble 6) |
| Send to cluster → "Paid … swapped to 0.56 USDC" | ~10 s |
| Simulate payout → Paid ₹50 | ~5 s |

## Blockers found and fixed

1. **Mobile Wallet Adapter was never in any APK.** Metro resolves `./mwa` by trying each extension (`ts`, `tsx`, …) with its platform variants before the next extension, so `wallet/mwa.ts` (the web fallback that wraps the demo wallet) beat `wallet/mwa.native.tsx` on Android. Proof: the onboarding button read "Create wallet", and the bundle had none of `mwa.native.tsx`'s strings. Fix: the fallback is `mwa.tsx`. Guards: `frontend/scripts/check-platform-files.mjs` (fails on any shadowed platform file; proven against the old layout) and a CI step that fails if the bundle lacks the MWA code or contains a CoinGecko key. Commit `a981dcc`.
2. **Made-up ₹ rate.** With `/api/config` unreachable the keypad showed `1 USDC = ₹96.80` from `data/mock.ts`. Unknown is now 0 and shows "—". The rate sheet's "held for 10 minutes" now says 2 minutes. Commit `9d71295`.

## Stumbles fixed after the run (in v1.0.0)

3. Onboarding card covered the headline on a 1080×2400 phone (centred art spilled upward). Art is top-aligned and clipped. (`a981dcc`)
4. Receipt: "UPI reference  DEMO… (simulated)" ran past the card edge and hid the copy icon. `DetailRow`'s value column had no `minWidth: 0`, so Yoga didn't shrink the one-line text; "Simulated (DEMO)" moved to the sub line.
5. Wallet-ready screen said "It lives on this phone" after connecting an external wallet; now "It's connected on Solana devnet".
6. The gallery picker allowed multi-select, needing an extra Done tap; now single-select.

## Open (not fixed)

- **Approve → wallet took ~40 s** once. The backend log showed no request in that window, so the delay is likely before or inside the MWA session start (`transact` association), not the server. Re-measure on v1.0.0; if it repeats, log timestamps around `getSolPaymentTx` and `transact`.
- **Phone setup, not the app:** the phone's Private DNS (`family.adguard-dns.com`) resolved nothing on this Wi-Fi, so every call failed with `UnknownHostException`. Added a README troubleshooting line.
- **No USDC from the faucet:** it has 0 devnet USDC, so judges pay with SOL or the test tokens (the "Not enough USDC → Pick another token" path handles it). Owner to top up.
- Fake Wallet shows "Verification failed" on authorize: it can't verify the dApp identity URI (`sol-upi-v3.vercel.app`). Harmless for Fake Wallet; real wallets may warn.

## Secret scan

- `gitleaks git` over 32 commits: one finding, a false positive (`COINGECKO_API_KEY=` is empty in `backend/.env.example`; the rule read the next line). Fingerprint listed in `.gitleaksignore`; rerun clean.
- History grep for CoinGecko keys, private keys and Telegram tokens: only the pattern itself, quoted in the G24 task file.
- Real keys exist only in untracked, ignored `backend/.env` and `backend/.env.local`.
- APK bundle: no `CG-` key (checked locally and now in CI).
