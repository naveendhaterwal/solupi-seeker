# SolUPI for Seeker

**Scan, pay, done.**

Scan any UPI QR in India and pay it with a Solana token, priced in rupees by CoinGecko and signed with Mobile Wallet Adapter.

Built for **Long Tail: Seeker Mobile Apps with CoinGecko Data** (Superteam × CoinGecko, December 2026).

## Install the APK

Download **`solupi-seeker-v1.0.14.apk`** from the [latest release](https://github.com/naveendhaterwal/solupi-seeker/releases/latest) and install it on an Android phone (Seeker or any Android 10+). The release lists the APK's SHA-256.

You also need a wallet that speaks Mobile Wallet Adapter on devnet: **Fake Wallet** (from the [Mobile Wallet Adapter repo](https://github.com/solana-mobile/mobile-wallet-adapter)) or a wallet such as Phantom or Solflare switched to devnet.

| Pay | Confirm | Receipt | Activity |
|---|---|---|---|
| <img src="docs/readme/pay.png" alt="Pay keypad: ₹250, about 0.0481 SOL including the fee" width="190"> | <img src="docs/readme/confirm.png" alt="Confirm: pay ₹50 with test BONK, Spend Guard safe to spend, price locked" width="190"> | <img src="docs/readme/receipt.png" alt="Receipt: paid ₹50 to Test Chai Stall, Solana transaction and simulated UPI reference" width="190"> | <img src="docs/readme/activity.png" alt="Activity: one ₹50 payment to Test Chai Stall" width="190"> |

**What's real and what's simulated:** see [docs/REAL_VS_SIMULATED.md](docs/REAL_VS_SIMULATED.md). Payments are real Solana **devnet** transactions; the rupee payout to the merchant is simulated in judge mode. Screens above use test tokens and the sample QR below.

## Try it in 3 minutes (judges)

1. Open SolUPI → **Connect wallet** → approve in your wallet.
2. **Wallet** tab → **Get test funds**. One tap sends devnet SOL plus test BONK, JUP and SKR.
3. **Pay** tab → tap the orange **Scan** disc → point the camera at the QR below, or use **Upload QR** with a saved copy.
4. On **Confirm**, tap **From** and pick a token (try **BONK (test)**). Check the **Spend Guard** line, then **Pay**.
5. Approve in the wallet (in Fake Wallet: **Authorize**, then **Send transaction to cluster**) → watch it confirm on Solana → tap **Simulate merchant payout (DEMO)** → **View details** for the receipt and its Solana transaction.

**If balances and prices don't load:** the phone can't reach `solupi-seeker-api.vercel.app`. A custom Private DNS (Settings → Private DNS) that doesn't work on your network is a common cause; set it to Automatic.

<img src="docs/judge-qr.png" alt="Sample UPI QR: Test Chai Stall, INR 50, test@ybl" width="260">

The QR holds `upi://pay?pa=test@ybl&pn=Test%20Chai%20Stall&am=50&cu=INR`. `test@ybl` is not a real account. Any real Indian UPI QR also scans; in judge mode no rupees move.

## How CoinGecko is used

Every call goes through the backend with a Pro API key that never ships in the app. Each screen that shows CoinGecko data says "Price data by CoinGecko".

| Endpoint | What it powers | Code |
|---|---|---|
| `/simple/price?ids=usd-coin&vs_currencies=inr` | The live ₹ per USDC rate on the keypad, Confirm and the receipt | `backend/src/services/market/coingecko.ts` (`getUsdcInrRate`), `backend/src/services/quote/quoteService.ts` |
| `/simple/token_price/solana` | ₹ and USD price of the token you pay with, and the amount the desk locks for the price lock | `coingecko.ts` (`getInrPrice`), `backend/src/services/swap/desk.ts` |
| `/onchain/simple/networks/solana/token_price/{mint}` | Fallback price for tokens CoinGecko doesn't list | `coingecko.ts` (`getInrPrice`) |
| `/onchain/networks/solana/tokens/{mint}/info` | Spend Guard: trust score, top-10 holder share, mint and freeze authority, honeypot flag | `coingecko.ts` (`getGuard`), `backend/src/services/market/guardRules.ts` |
| `/onchain/networks/solana/tokens/{mint}?include=top_pools` | Spend Guard: pool liquidity compared with the payment size | `coingecko.ts` (`getGuard`) |

**Spend Guard** turns those facts into one verdict on Confirm: green (safe to spend), amber (check before paying), red (blocked, pick another token), or "no safety data" (amber, never blocks). Rules and thresholds live in `guardRules.ts`, with tests in `backend/test/guardRules.test.ts`.

## How Solana is used

- **Mobile Wallet Adapter** connects the wallet and signs every payment. SolUPI never holds your private key.
- **One atomic transaction per payment** (devnet): your token → the SolUPI desk, the desk's USDC → the treasury for the exact quoted amount, and a memo with the payment ID. The desk partially signs; you sign and pay the network fee. Either every leg lands or none does.
- **The backend verifies on-chain** before it marks a payment paid: the signer, the exact USDC to the treasury, at least the locked token amount to the desk, and the memo (`backend/src/services/solana/verify.ts`).
- **Seeker perks:** holding a Seeker Genesis Token (checked read-only on mainnet with `@solana-mobile/skr-genesis-token`) shows a Seeker badge and removes the desk fee on any token; if the check takes longer than 2.5 s it fails closed to the normal 0.5% fee. Paying with **SKR** costs no desk fee for anyone. Profile shows your `.skr` name (`@solana-mobile/skr-domain`).
- **Devnet test tokens:** BONK, JUP and SKR exist as devnet mints priced as their mainnet tokens. The app labels them "devnet test token · priced as …" everywhere.

## What was built from 1 December 2026

Tag [`pre-hackathon`](https://github.com/naveendhaterwal/solupi-seeker/tree/pre-hackathon) is SolUPI as it stood before 1 December 2026: the Expo app (UPI QR parsing, pay flow, design system) and the Express backend (payment state machine, devnet swap desk), built in October and November 2026.

Built during the hackathon:

- Backend on Vercel serverless as the judge host ([540b1b5](https://github.com/naveendhaterwal/solupi-seeker/commit/540b1b5)).
- Mobile Wallet Adapter connect and signing on devnet ([73196ad](https://github.com/naveendhaterwal/solupi-seeker/commit/73196ad), [7ee33f8](https://github.com/naveendhaterwal/solupi-seeker/commit/7ee33f8)).
- CoinGecko quote and Spend Guard proxy ([584b9b5](https://github.com/naveendhaterwal/solupi-seeker/commit/584b9b5), [a33df0d](https://github.com/naveendhaterwal/solupi-seeker/commit/a33df0d), [aba9196](https://github.com/naveendhaterwal/solupi-seeker/commit/aba9196)).
- Release APK built and signed in GitHub Actions ([c8f59a7](https://github.com/naveendhaterwal/solupi-seeker/commit/c8f59a7), [4ad57c0](https://github.com/naveendhaterwal/solupi-seeker/commit/4ad57c0)).
- Pay with any test token priced by CoinGecko, with a price lock ([df205d8](https://github.com/naveendhaterwal/solupi-seeker/commit/df205d8), [f9c2802](https://github.com/naveendhaterwal/solupi-seeker/commit/f9c2802)).
- Spend Guard verdicts, the Seeker Genesis Token check and the SKR 0% fee ([7a0a4c9](https://github.com/naveendhaterwal/solupi-seeker/commit/7a0a4c9), [3d1e93e](https://github.com/naveendhaterwal/solupi-seeker/commit/3d1e93e)).
- CoinGecko as the primary ₹ rate; receipts show the token paid and the attribution; terms and privacy pages ([09203b6](https://github.com/naveendhaterwal/solupi-seeker/commit/09203b6)).
- One-tap test funds, a "not enough balance" state, and exact ₹ prices for tiny-priced tokens ([edaa6ef](https://github.com/naveendhaterwal/solupi-seeker/commit/edaa6ef), [e19caa4](https://github.com/naveendhaterwal/solupi-seeker/commit/e19caa4)).
- Wallet reads go through the backend's RPC instead of the rate-limited public node ([b6e0c5c](https://github.com/naveendhaterwal/solupi-seeker/commit/b6e0c5c)).
- Payment progress as a folding step stack (approve → confirm on Solana → UPI payout) with a failed state ([d2424d6](https://github.com/naveendhaterwal/solupi-seeker/commit/d2424d6)).
- Backend failover: backup Solana RPCs and a backup token price (last good price, then DexScreener) when CoinGecko is unreachable ([569be11](https://github.com/naveendhaterwal/solupi-seeker/commit/569be11)).
- Merchant names from any UPI QR: `pn`, BharatQR tags 59 and 64, links nested inside BharatQR, readable UPI IDs, and "<App> merchant" for app-generated IDs; placeholder names like "null" are ignored (v1.0.9).
- Swap shows a live Jupiter price, a live estimate and the devnet per-swap limit (with a Max chip) before any quote, even with no wallet connected (v1.0.10).
- Swaps appear in Activity, read straight from Solana; balances refresh on every screen after a swap; pull to refresh on Wallet, Swap and Activity; last good prices kept if one price call fails (v1.0.11).
- SKR and Seeker owners pay no SolUPI fee at all (desk and ₹ fee both 0); swiping the wallet approval sheet now asks to cancel instead of leaving a screen with no buttons (v1.0.12).
- Every API call now has a deadline (12 s, GETs retried once), so a network stall shows an error instead of spinning forever on Spend Guard or prices (v1.0.13).
- Confirm and Processing no longer wait for a touch before fetching the quote, Spend Guard or opening the wallet (screen freeze off on the root stack); payment status shows within 2 s (v1.0.14).
- Visual polish: Warm Ivory as the selection colour ([0a14132](https://github.com/naveendhaterwal/solupi-seeker/commit/0a14132), [4bc8c3e](https://github.com/naveendhaterwal/solupi-seeker/commit/4bc8c3e)).

Full list: `git log --oneline pre-hackathon..main`.

## Run it yourself

**Backend** (Node 22 and a Postgres database such as Neon):

```bash
cd backend
cp .env.example .env    # fill in DATABASE_URL, the SOLANA_* values, COINGECKO_API_KEY, desk and faucet keypairs
npm install
npm run db:migrate
npm run dev             # http://localhost:4000
npm test
```

**App** (Expo SDK 57):

```bash
cd frontend
cp .env.example .env    # optional: EXPO_PUBLIC_API_URL to use your own backend
npm install
npx expo start          # press w for web (demo wallet)
```

Mobile Wallet Adapter and the camera need a development or release build; web and Expo Go run with a demo wallet. The release APK is built by `.github/workflows/android-release.yml`.

**Legal:** [Terms](https://solupi-seeker-api.vercel.app/terms) · [Privacy](https://solupi-seeker-api.vercel.app/privacy)
