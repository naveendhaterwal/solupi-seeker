SolUPI for Seeker v1.0.2: scan any UPI QR in India and pay it with a Solana token, priced in rupees by CoinGecko and signed with Mobile Wallet Adapter.

**Runs on Solana devnet. The rupee payout to the merchant is simulated in judge mode; no real rupees move.**

## Install

1. Download `solupi-seeker-v1.0.2.apk` below and install it on an Android 10+ phone (Seeker or any Android).
2. Install a Mobile Wallet Adapter wallet on devnet: Fake Wallet (from the [Mobile Wallet Adapter repo](https://github.com/solana-mobile/mobile-wallet-adapter)), or Phantom or Solflare switched to devnet.
3. Follow **Try it in 3 minutes** in the [README](https://github.com/naveendhaterwal/solupi-seeker#try-it-in-3-minutes-judges).

SHA-256 (`solupi-seeker-v1.0.2.apk`):

```
c6a04fcd4605ab997476ecdbee94b063817a827eb6ee3e003f62a18f6a9f2821
```

Check it with `shasum -a 256 solupi-seeker-v1.0.2.apk` (macOS, Linux) or `certutil -hashfile solupi-seeker-v1.0.2.apk SHA256` (Windows).

## In this release

- Confirm no longer gets stuck on "Preparing quote" when the price arrives slowly or you switch token mid-request.
- The Approve sheet shows the locked rate and SolUPI's fee, in the same format as Confirm.
- Send: Max never asks for more than you hold, and the network shows before you review. SOL amounts show a ₹ estimate from CoinGecko's live price.
- Clearer copy: the wallet-ready screen says Solana devnet, the scanner explains what the camera is for, and Pay to no longer says "Pay ₹0".
- Presses settle in 150 ms with no bounce, and turn into a gentle fade when the phone's reduce-motion setting is on.

From v1.0.1: one money format, the press-down Pay and Approve buttons with a haptic, and the new splash line **Scan, pay, done.**

v1.0.0 features: pay any UPI QR with SOL, USDC or devnet test BONK, JUP and SKR, priced in ₹ by CoinGecko; Spend Guard; one atomic devnet transaction per payment checked on-chain by the backend; Seeker perks; one-tap test funds.

Version code 4. Built and signed in GitHub Actions from tag `v1.0.2`.
