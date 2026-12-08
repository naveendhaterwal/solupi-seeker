# SolUPI × Long Tail: master plan

_Written 2026-12-08. Deadline: **15 Dec 23:59 UTC = 16 Dec 05:29 IST**. Our internal deadline is **15 Dec 20:00 IST**. Winners are announced 22 Dec._

**Track:** [Seeker Mobile Apps with Coingecko Data](https://superteam.fun/earn/listing/long-tail-seeker-mobile-apps-with-coingecko-data). The prizes are $3,000 / $2,000 / $1,250 USDC plus Seeker phones, the same cash as the bigger tracks, with 61 entries against 164–195 in those.
**Source research:** `~/Downloads/long_tail_solana_mobile_strategy_report.md` (Gemini). The checks below show what holds up.

---

## 1. The pitch (one sentence, used everywhere)

> **Scan any UPI QR in India and pay it with whatever Solana token you hold. Coingecko prices it in rupees and checks the token is safe to spend before you sign with Mobile Wallet Adapter.**

Why this wins the track's lens (*"only makes sense on a phone"*): the camera scans a real QR at a real shop counter. India has the world's largest QR payment network, and the listing's own idea list includes *"Tap to pay with any token… settled in USDC"*.

What counts as **new since 1 Dec** (the README must say this exactly):
1. Pay with **any token** (SOL, USDC, SKR, JUP, BONK…) instead of USDC only.
2. **Coingecko rupee quote**, locked for 120 s, with attribution.
3. **Spend Guard**: a Coingecko safety and liquidity check before signing.
4. **Mobile Wallet Adapter / Seeker Connect** signing, replacing the built-in burner wallet.
5. **Seeker perks**: a Seeker Genesis Token (SGT) badge and 0% fee when paying with SKR.
6. Judge mode, an in-app devnet faucet, and a "Scan & Pay" app shortcut.

The UPI QR parsing, backend payment state machine and design system already existed (Oct–Nov). The README says so plainly. Hiding it is the one thing that would get us disqualified for "fabricated" work.

---

## 2. What the Gemini report got right, wrong, or couldn't know

| Claim | Status | Evidence / correction |
|---|---|---|
| Coingecko `simple/token_price/solana` returns INR directly | ✅ **Verified** | Called it today: USDC = ₹92.71, SOL = ₹5,494 |
| Onchain (long-tail) price endpoint is USD-only | ⚠️ Unverified | Needs an API key (401 without one). Test it on Day 1 with the hackathon key. Fallback: USD × (USDC→INR) |
| Competitor **Wary** (token safety, Kotlin, Seeker Connect, SGT, Cloudflare proxy) | ✅ **Real and strong** | `ayane-04/wary`, last push 6 Dec, has a `proxy/` folder and legal pages. **It sets the quality bar.** Our Spend Guard must be a gate inside paying, not the product, or we look like a weaker Wary |
| SeekerClaw, NOMI repos exist | ✅ Verified | Both on GitHub |
| KonekPay "Real vs Simulated" README | ❓ Repo returns 404 | Keep the idea, since it's good practice anyway, but don't cite KonekPay |
| CLOCK IN winners ("most of them move money") | Plausible, not checked | Doesn't change the plan |
| "Payments/QR lane is empty" | Partly true | Absence of evidence: X posts aren't indexed and repos can be private. Plan as if 2 rivals exist |
| **Missed by the report:** judges paying real ₹ | ❌ **Big gap** | Today every payment goes to the Telegram operator, who pays **real rupees**. A judge scanning any QR on devnet would cost you real money or hang at "Waiting for UPI". See Decision D2 |
| **Missed:** "any token" can't swap on devnet | ❌ Gap | Jupiter has no devnet. See Decision D3 |
| **Missed:** backend must be up 15–22 Dec | ❌ Gap | Judges test the APK at any time that week. The Mac + tunnel setup can't promise that. See Decision D1 |
| Home-screen widget (steal #8) | Too expensive | Needs a custom native module. Use an **app shortcut** (long-press icon → "Scan & Pay") plus haptics instead |

---

## 3. Decisions: ✅ all five accepted 2026-12-08 (logged in `docs/PROJECT_STATUS.md` §7)

> **D4 revised 8 Dec (owner):** the hackathon repo `naveendhaterwal/solupi-seeker` is built on the existing SolUPI app (tag `pre-hackathon` = baseline). The official template's MWA wiring goes in as its own commit. Old public repos are now private.
>
> D3 note: a devnet swap desk already exists (`backend/src/services/swap/desk.ts`). Reuse it and reprice it from Coingecko instead of building a new treasury path.

| # | Decision | Recommendation | Why |
|---|---|---|---|
| **D1** | Where does the backend live 15–22 Dec? | **Fly.io or Koyeb free tier** for the Express API, Neon stays as the DB, Coingecko proxy inside the same API | Render/Railway were blocked before. The judge path dies if the API is down. Mac + tunnel is OK for filming the video, not for judging |
| **D2** | What happens when a **judge** pays? | **Judge mode = devnet + settlement simulated and labelled** ("DEMO: merchant payout simulated"). Real Telegram operator settlement happens **only** in the video, paying your own Slice UPI | Protects your money, and judges never get stuck. The listing rejects *fabricated results*, and labelling it honestly is what keeps it from counting as one |
| **D3** | How does "pay with any token" work on devnet? | **The treasury accepts the token at the Coingecko price** (user sends SOL/USDC/test-SKR to the treasury; the backend verifies the amount against the locked quote). Prices and Spend Guard use **mainnet** data via the existing devnet→mainnet mint map in `jupiter.ts`. README: "in production the treasury swaps to USDC through Jupiter" | No DEX needed on devnet. Every number shown is real Coingecko data |
| **D4** | Template rule: *"Start from an official template"* | **New repo `solupi-seeker` from `npx solana-mobile@latest create` (Expo template)**, then move SolUPI's `src/` in | It's listed under *Requirements*. Starting from the template also gives MWA wired up and a clean git history that starts on 8 Dec |
| **D5** | Which wallet path for judges? | MWA with `chain: solana:devnet`. Test with **Fake Wallet** first, then Phantom (devnet) | Seed Vault Wallet may not sign on devnet, so the README tells judges to use Fake Wallet or Phantom-devnet. Check on Day 1 |

---

## 4. Problems in SolUPI today (step 4 of your list)

**Disqualifiers (P0): fix or don't submit**
1. No Mobile Wallet Adapter. The app signs with its own burner key.
2. No Coingecko anywhere. Prices come from Jupiter.
3. Not scaffolded from the official template.
4. No public repo for the app. `solupi-backend` is private.
5. Secrets sit beside the code: `client_secret_*.json`, `test-wallet.json` (project root), Telegram token in `backend/.env`. One leaked key = *"out of the running"*.
6. Settlement needs a human (operator) and real rupees, so it breaks for judges (D2).
7. The backend isn't hosted for judging week (D1).

**Score losers (P1)**
8. USDC-only payment, so it isn't the "long tail" theme.
9. No Coingecko attribution anywhere.
10. No signed release APK on GitHub Releases. The phone build is a dev client.
11. No legal pages, dApp Store assets or SGT/SKR use (bonus criteria).
12. Project root is littered with `shot_*.png`, `*.xml` dumps and `website-v1/`. Judges will open the repo. Ship a clean one.

**Nice to have (P2): only if time remains**
13. Refund flow (G15), price-alert push notifications, NFC. **Cut these.**

---

## 5. The 8-day schedule (steps 5–7: fix → UI → submit)

Roles per `CLAUDE.md`: **Antigravity implements, Claude verifies** each day's gate with evidence (phone screenshot, tx on Solscan, grep). A day isn't done until its **gate** passes.

### Day 0 · Tue 8 Dec: setup (you, ~2 h)
- [ ] Register on Superteam Earn for the Seeker track.
- [ ] **Fill in the Coingecko Analyst key form now** (closes 12 Dec 23:59 UTC).
- [x] Decide D1–D5 (accepted 8 Dec).
- [ ] Move `client_secret_*.json` and `test-wallet.json` out of the project folder. Rotate the Telegram bot token.
- [ ] Post #1 on X: "Building SolUPI for @solanamobile Seeker…" tagging `@solanamobile @coingecko_api @superteam`.
- **Gate:** key form submitted, decisions written in `docs/PROJECT_STATUS.md`.

### Day 1 · Wed 9 Dec: foundation (the riskiest work first) → task file `docs/tasks/G19_HACKATHON_DAY1_FOUNDATION.md`
- [ ] Scaffold `solupi-seeker` from the Expo template. Connect + sign with **Fake Wallet before any feature code** (the listing says this too).
- [ ] Port `src/theme`, `src/components` and the pay screens. Swap `src/wallet` for an MWA `WalletService` (keep the same interface so screens don't change).
- [ ] Backend: `GET /api/market/quote?mint&inr` and `GET /api/market/guard?mint`, with a 20 s cache. The key lives in the server env only.
- [ ] Deploy the backend (D1).
- **Gate:** on the phone, connect with Fake Wallet → sign a devnet memo tx → Solscan link opens. `grep -r COINGECKO frontend/` finds nothing.

### Day 2 · Thu 10 Dec: any-token pay (the new feature)
- [ ] Token picker on Confirm: wallet tokens with their ₹ value (Coingecko).
- [ ] Quote locked 120 s with a countdown, "Price data by CoinGecko" attribution beside the rate.
- [ ] Backend verifies the token transfer against the locked quote (D3). Payment state machine unchanged.
- [ ] Judge mode settlement (D2).
- **Gate:** scan a real UPI QR → pay ₹50 with **SOL** on devnet → receipt shows SOL amount, ₹, rate, Coingecko attribution and the Solscan link.

### Day 3 · Fri 11 Dec: Spend Guard + Seeker perks
- [ ] Spend Guard: green / amber / red from `gt_score`, mint/freeze authority, honeypot flag, pool liquidity vs. payment size. Red blocks payment and explains why in plain words.
- [ ] SGT badge (check wallet for a Genesis Token). SKR pays a 0% fee.
- [ ] In-app "Get test funds" for judges (the `/api/faucet` route already exists).
- [ ] App shortcut "Scan & Pay", plus haptics on scan, quote lock and success.
- **Gate:** a known rug token shows red and can't be paid. SKR shows the 0% fee.

### Day 4 · Sat 12 Dec: first release APK + judge dry run
- [ ] Release build (local Gradle with the 8 GB caps; stop Metro, the backend and websites first).
- [ ] **Judge dry run**: on a clean device or emulator, install the APK → Fake Wallet → faucet → scan → pay → receipt, **following only the README**. Write down every stumble.
- **Gate:** a full judge path in under 3 minutes with no help.

### Day 5 · Sun 13 Dec: fix + UI polish (step 6)
- [ ] Fix everything from the dry run.
- [ ] Polish **only the screens in the demo**: Pay keypad, Scanner, Confirm (token + guard + quote), Processing, Receipt. Check all 13 design principles, 360/390/412 widths and contrast.
- [ ] "Real vs Simulated" table, `/terms` and `/privacy` pages, dApp Store icon and banner.
- [ ] Post #2 on X: a 20 s clip of the scan → pay flow.
- **Gate:** Claude's design QA pass on those 5 screens. Typecheck, lint and expo-doctor are clean.

### Day 6 · Mon 14 Dec: README + demo video + final APK
- [ ] README with these headings in order: one-line pitch · **Install the APK** (top) · Judge quick start · What was built from 1 Dec · How Coingecko API is used (endpoint → file table) · How Solana is used · Real vs Simulated · Setup + `.env.example` · 3–4 GIFs.
- [ ] Demo video ≤ 3:00 on a **real phone** (script in §6).
- [ ] Final release APK on GitHub Releases. Repo public. Run a secret scan of the git history (`gitleaks`).
- **Gate:** a fresh clone and a fresh APK install both work. The video link opens logged out.

### Day 7 · Tue 15 Dec: submit (step 7)
- [ ] Submit by **20:00 IST**: repo, APK link, video, README.
- [ ] Post #3 on X: the full video.
- [ ] Keep the backend up and watch logs until 22 Dec.

---

## 6. Demo video script (≤ 3:00)

| Time | Shot |
|---|---|
| 0:00–0:10 | **Hook:** phone at a real shop QR. "I have SOL. The chai stall takes UPI. Watch." |
| 0:10–0:30 | Problem: 400M+ Indians pay by UPI QR, and crypto can't touch it without an exchange and a bank transfer |
| 0:30–1:50 | **Live, one take:** scan → ₹ amount → pick token → Coingecko quote + Spend Guard green → MWA approval sheet → processing → receipt + Solscan. Then a rug token turning red |
| 1:50–2:20 | How it works: Coingecko endpoints, MWA, treasury, operator settlement. Show the Real vs Simulated table on screen for 10 s |
| 2:20–2:45 | Seeker perks: SGT badge, SKR 0% fee, app shortcut |
| 2:45–3:00 | Who's building it and what's next (licensed payout partner, dApp Store) |

Film the real UPI settlement to **your own Slice account** only, and say on camera that it's an operator-settled demo.

---

## 7. Cut list (don't do these, whatever happens)
NFC tap-to-pay · price-alert push notifications · home-screen widget · refund flow · website changes · new Figma screens · iOS. If a day slips, cut Day 3 items in this order: app shortcut → SGT badge → SKR fee. **Never cut** MWA, Coingecko quote, Spend Guard, the APK or the judge dry run.

## 8. Risks to watch

| Risk | Early sign | Response |
|---|---|---|
| Template port takes more than 1 day | Day 1 gate not passed by evening | Keep the template's MWA screen and add SolUPI screens one at a time. Don't port everything |
| Gradle build freezes the 8 GB Mac | Build > 25 min | Stop everything else. As a last resort spend 1 EAS credit on the final build only |
| Hosted backend sleeps (free tier cold start) | First request > 10 s | Health-check ping every 10 min from a scheduled task; show a "waking server" state in the app |
| Coingecko rate limit | 429s in logs | 20 s server cache. 500 calls/min is plenty for judges |
| Seed Vault won't sign devnet | Day 1 test | README directs judges to Fake Wallet / Phantom-devnet |
