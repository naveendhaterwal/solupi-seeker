# G23: Day 5: fixes, UI polish, honesty pages (P0 / P1)

_Antigravity · Gemini 4 Hydrogen (Medium). Read `docs/hackathon/ANTIGRAVITY.md` and `frontend/DESIGN.md` first._

**Done means:** every open FIX item from the G20/G21 reviews is closed; the 5 demo screens pass Claude's design QA; the repo has a Real vs Simulated table, legal pages and dApp Store assets.

---

## Part A: fixes from the dry run
Do **only** the open FIX items Claude lists in `docs/hackathon/reviews/G21_REVIEW.md` ("carry to G23" section), in its order. If there are none, skip Part A. In the report, give one line per item: the fix and its commit.

## Part B: polish the 5 demo screens (no other screens)
**Pay keypad · Scanner · Confirm (token + guard + quote) · Processing · Receipt**
For each screen, check and fix against `RULES.md` §2 (7 UI principles + 13 graphic principles + the rad-spacing scale):
- **One emphasis per screen:** the ₹ amount first, then the token amount, chain details last.
- Spacing only from the 4/8/12/16/24/32 scale. Repeated parts identical (radii, row heights, icon discs).
- Contrast AA (small text ≥ 4.5:1 using `status.*.fg`). 44 pt targets. Labels and roles on every pressable.
- **Receipt** shows: ₹ amount, token + amount, rate, "Price data by CoinGecko", payment ID, Solscan link, and "DEMO: payout simulated" in judge mode.
- Web check: `npx expo start`, press `w`, screenshot each screen at **360, 390, 412** widths (`docs/proof/G23/web/`). No horizontal overflow.
- Phone check: one screenshot per screen (`docs/proof/G23/phone/`).

## Part C: honesty + store readiness
1. **`docs/REAL_VS_SIMULATED.md`**, also linked from the README:

   | Part | Real today | Simulated (judge mode) | In production |
   |---|---|---|---|
   | UPI QR scan + parse | ✅ | | |
   | Coingecko ₹ prices, Spend Guard | ✅ live API | | |
   | Wallet connect + sign (MWA) | ✅ devnet | | mainnet |
   | Token → desk → USDC → treasury | ✅ devnet tx | test tokens priced as mainnet | Jupiter swap, mainnet |
   | Merchant paid in ₹ | | ✅ DEMO button | licensed payout partner; operator flow shown in video |
2. **Legal pages:** `GET /terms` and `GET /privacy` on the backend return a short plain HTML page each (what data we store: wallet address, payment records; no keys; devnet demo). Deploy. Check both URLs open.
3. **dApp Store assets** in `docs/dapp-store/`: icon 512×512 PNG (from the existing app icon), banner 1200×600 (real UI screenshot + wordmark, no rendered 3D or glow, per RULES §7), and 4 phone screenshots from Part B.

_Order change (8 Dec): the whole plan runs in one day, so this task comes **before** the release build. G22 + G24 are done together afterwards as the final step._

## Verify (Claude)
- [ ] Every carried FIX item is closed with a commit.
- [ ] Claude's design QA on the 5 screens: all 7 + 13 principles pass at 360/390/412.
- [ ] `/terms` and `/privacy` return 200 on Vercel.
- [ ] Typecheck, lint, expo-doctor, tokens grep clean. Backend tests pass.
