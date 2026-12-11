# Hackathon checklist (one page)

Track: Long Tail · Seeker Mobile Apps with CoinGecko Data. **Submit by 15 Dec 2026, 20:00 IST.**
Updated 12 Dec. Tick a box only after it's checked (phone, web or code), not when it's "written".

## Done

- [x] Connect wallet over Mobile Wallet Adapter (Seed Vault on a Seeker; Fake Wallet / Phantom-devnet for judges)
- [x] Pay any UPI QR with SOL, BONK, JUP, SKR or USDC (CoinGecko prices, quote lock, devnet)
- [x] Spend Guard on Confirm (CoinGecko on-chain data)
- [x] Seeker Genesis Token check (official package, mainnet read) → "Seeker" badge
- [x] SKR pays 0% fee (Seeker perk)
- [x] In-app "Get test funds" (faucet) for judges
- [x] `/terms` and `/privacy` pages on the API
- [x] Premium onboarding with 3D art; Wallet ready and Profile in the same style
- [x] Screen motion: tab switches, pushed screens, sheets (frame counts checked on the phone)
- [x] Motion audit fixes (sheets, success screen, failed state, splash)
- [x] v1.0.4 APK on GitHub Releases, installed and tested on the realme phone
- [x] Anti-slop skill (`~/.claude/skills/anti-slop`) used as the UI gate

## In progress now

- [x] **Seeker ID** code: `GET /api/seeker/profile` (official `@solana-mobile/skr-domain`), name on Profile. Checked on mainnet: alice.skr's wallet → "alice.skr" + Genesis Token
- [x] **Genesis Token perk** code: server charges a Seeker owner 0% on any token, fails closed to 0.5% after 2.5 s; Pay and Confirm estimates match. 122 backend tests + app tests pass
- [x] DB migration `0005_seeker_fee` applied, API deployed and checked live (alice.skr wallet → name + Genesis Token)
- [x] Website: real v1.0.4 screenshots in hero and proof card (local, not deployed)
- [ ] Website 3D phone → Seeker. Official 3D file is Cinema 4D (`Seeker_Final.c4d`), not web-ready. Plan: official press renders ("Seeker Images") instead. Needs download OK

## Pending: needs you

- [ ] **CoinGecko key form**: closes **12 Dec 23:59 UTC** (today, 05:29 IST 13 Dec)
- [x] **Logo**: split-stadium "S" (orange on #0B0B0B), vector in `logoPaths.ts`; app icons, splash, favicon; launch screen is mark-only. Custom wordmark idea saved in `docs/brand/future/`
- [ ] Approve website commit + deploy (sol-upi-landing-page → Vercel)
- [ ] Top up the faucet's devnet USDC
- [ ] Make `solupi-seeker` public (after the secret scan below)
- [ ] Record the demo video (≤ 3:00, real phone; script in `DEMO_SCRIPT.md`)
- [ ] X posts #2 (clip) and #3 (full video)
- [ ] Submit on Superteam Earn: repo, APK link, video, README

## Pending: Claude / Antigravity

- [ ] v1.0.5 APK (new logo + Seeker ID + perk): tagged, CI building; then install on phone
- [ ] Secret scan of git history (`gitleaks git --redact -v .`) before the repo goes public
- [ ] README: 3–4 current screenshots/GIFs, "Install the APK" at the top
- [ ] dApp Store assets: 512 icon, banner, screenshots (after the logo)
- [ ] SKR has no logo in "Pay with" (shows "SK"): official "SKR Token Logo" is in the Seeker press kit
- [ ] ~30 s "Waiting for wallet approval" delay: find the cause
- [ ] Judge dry run on a clean install following only the README
- [ ] App shortcut "Scan & Pay" (nice to have)
