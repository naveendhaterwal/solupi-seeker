SolUPI for Seeker v1.0.1: scan any UPI QR in India and pay it with a Solana token, priced in rupees by CoinGecko and signed with Mobile Wallet Adapter.

**Runs on Solana devnet. The rupee payout to the merchant is simulated in judge mode; no real rupees move.**

## Install

1. Download `solupi-seeker-v1.0.1.apk` below and install it on an Android 10+ phone (Seeker or any Android).
2. Install a Mobile Wallet Adapter wallet on devnet: Fake Wallet (from the [Mobile Wallet Adapter repo](https://github.com/solana-mobile/mobile-wallet-adapter)), or Phantom or Solflare switched to devnet.
3. Follow **Try it in 3 minutes** in the [README](https://github.com/naveendhaterwal/solupi-seeker#try-it-in-3-minutes-judges).

SHA-256 (`solupi-seeker-v1.0.1.apk`):

```
0d92df9647ed5e71af0463b3c655520cfa20d2c512b78e02bd0b471062167535
```

Check it with `shasum -a 256 solupi-seeker-v1.0.1.apk` (macOS, Linux) or `certutil -hashfile solupi-seeker-v1.0.1.apk SHA256` (Windows).

## In this release

Everything from v1.0.0, plus polish from a full screen review and a study of CRED and Slice:

- One money format everywhere: ₹50 rather than ₹50.00, and token amounts with sensible decimals.
- Pay and Approve press down onto their edge with a haptic, so committing money feels physical. Typed amounts no longer bounce.
- Receipt and payment details no longer overflow on long values; Activity is grouped by day.
- Profile and wallet copy now describe a Mobile Wallet Adapter wallet accurately; the "shop wasn't paid" screen says where the money is and shows a copyable payment ID.
- New splash line: **Scan, pay, done.**

v1.0.0 features: pay any UPI QR with SOL, USDC or devnet test BONK, JUP and SKR, priced in ₹ by CoinGecko; Spend Guard; one atomic devnet transaction per payment checked on-chain by the backend; Seeker perks; one-tap test funds.

Version code 3. Built and signed in GitHub Actions from tag `v1.0.1`.
