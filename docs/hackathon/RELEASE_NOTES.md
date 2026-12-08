SolUPI for Seeker v1.0.0: scan any UPI QR in India and pay it with a Solana token, priced in rupees by CoinGecko and signed with Mobile Wallet Adapter.

**Runs on Solana devnet. The rupee payout to the merchant is simulated in judge mode; no real rupees move.**

## Install

1. Download `solupi-seeker-v1.0.0.apk` below and install it on an Android 10+ phone (Seeker or any Android).
2. Install a Mobile Wallet Adapter wallet on devnet: Fake Wallet (from the [Mobile Wallet Adapter repo](https://github.com/solana-mobile/mobile-wallet-adapter)), or Phantom or Solflare switched to devnet.
3. Follow **Try it in 3 minutes** in the [README](https://github.com/naveendhaterwal/solupi-seeker#try-it-in-3-minutes-judges).

SHA-256 (`solupi-seeker-v1.0.0.apk`):

```
bb8da7b6714721a5770931b36816da28e8e3ca5399864e7aa5b2999c409d25e7
```

Check it with `shasum -a 256 solupi-seeker-v1.0.0.apk` (macOS, Linux) or `certutil -hashfile solupi-seeker-v1.0.0.apk SHA256` (Windows).

## In this release

- Pay any UPI QR with SOL, USDC or devnet test BONK, JUP and SKR. CoinGecko prices it in ₹, and the price is locked for 2 minutes.
- Spend Guard: a verdict from CoinGecko on-chain data (liquidity, top-10 holders, mint and freeze authority, honeypot flag, score) before you pay.
- One atomic devnet transaction per payment: your token goes to the desk and the desk's USDC goes to the treasury, with a memo. The backend checks it on-chain before marking the payment paid.
- Seeker perks: a Seeker Genesis Token badge, and no desk fee when you pay with SKR.
- One-tap test funds, and a "not enough balance" state that suggests another token.

Version code 2. Built and signed in GitHub Actions from tag `v1.0.0`.
