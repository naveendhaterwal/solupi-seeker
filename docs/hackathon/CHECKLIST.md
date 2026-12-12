# Hackathon checklist (one page)

Track: Long Tail · Seeker Mobile Apps with CoinGecko Data. **Submit by 15 Dec 2026, 20:00 IST.**
Updated 13 Dec. Tick a box only after it's checked (phone, web or code), not when it's "written".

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
- [x] Website: real v1.0.5 screenshots in How it works, live latest-proof card, Download APK pill; deployed to sol-upi-v3.vercel.app (`ce15704`, `60a45d1`)
- [ ] (dropped: real screenshots used instead) Website 3D phone → Seeker. Official 3D file is Cinema 4D (`Seeker_Final.c4d`), not web-ready. Plan: official press renders ("Seeker Images") instead. Needs download OK

## Pending: needs you

- [x] **CoinGecko key form**: filled; API key received (lives only in the backend env)
- [x] **Logo**: split-stadium "S" (orange on #0B0B0B), vector in `logoPaths.ts`; app icons, splash, favicon; launch screen is mark-only. Custom wordmark idea saved in `docs/brand/future/`
- [x] Approve website commit + deploy (sol-upi-landing-page → Vercel)
- [ ] Top up the faucet: 13 Dec it had 0.70 SOL, 0 USDC (gives 0.5 SOL a claim, so about one judge). Desk 1.03 SOL, 3.32 USDC
- [ ] Make `solupi-seeker` public (after the secret scan below)
- [ ] Record the demo video (≤ 3:00, real phone; script in `DEMO_SCRIPT.md`)
- [ ] X posts #2 (clip) and #3 (full video)
- [ ] Submit on Superteam Earn: repo, APK link, video, README

## Pending: Claude / Antigravity

- [x] v1.0.5 APK (new logo + Seeker ID + perk): on GitHub Releases, installed on the phone (icon and splash not yet checked on the phone)
- [x] Secret scan of git history: gitleaks over all refs, 13 Dec: no leaks; no PEM or byte-array keys, no keyed RPC URLs
- [x] README: 4 current screenshots, "Install the APK" (v1.0.5, latest release) at the top
- [x] dApp Store assets: 512 icon, banner, screenshots (after the logo)
- [~] SKR logo: official press-kit mark added in code (uncommitted), ships in v1.0.6
- [~] ~30 s wallet delay: payment_events show it is inside the wallet hand-off (backend under 2 s); confirm with adb logcat on the phone
- [ ] Judge dry run on a clean install following only the README
- [ ] App shortcut "Scan & Pay" (nice to have)
