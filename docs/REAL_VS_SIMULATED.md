# What is real and what is simulated

SolUPI for Seeker runs on **Solana devnet** in judge mode. This page says plainly which parts touch real systems and which are simulated, so nothing in the demo is mistaken for more than it is.

| Part | Real today | Simulated (judge mode) | In production |
|---|---|---|---|
| UPI QR scan and parse (camera or photo) | ✅ any real Indian UPI QR | | same |
| CoinGecko ₹ prices | ✅ live CoinGecko Pro API | | same |
| Spend Guard (liquidity, holders, score, honeypot) | ✅ live CoinGecko on-chain token data | | same |
| Wallet connect and signing (Mobile Wallet Adapter) | ✅ real MWA, real signatures | devnet, not mainnet | mainnet |
| Pay with USDC | ✅ real devnet USDC transfer to the treasury | | mainnet USDC |
| Pay with SOL or a token: token → desk, desk USDC → treasury, memo | ✅ one real atomic devnet transaction, verified on-chain by the backend | BONK, JUP and SKR are **devnet test tokens** priced as their mainnet tokens | real tokens routed through Jupiter on mainnet |
| Seeker Genesis Token badge | ✅ real check on **mainnet** (read-only) | | same |
| SKR 0% desk fee | ✅ applied to the test SKR token | test token | real SKR |
| Merchant paid in rupees over UPI | | ✅ "Simulate merchant payout (DEMO)" button; no rupees move | a licensed payout partner; an operator flow is shown in the video |
| Test funds | ✅ real devnet SOL, USDC and test tokens from the faucet | devnet only | none |

## How to tell in the app

- Test tokens always carry the label **"devnet test token · priced as …"**.
- The payout button reads **"Simulate merchant payout (DEMO)"**, with **"Judge mode: no real rupees move."** under it.
- Every payment links to its devnet transaction on Solscan, so each on-chain step can be checked independently.

## What the backend verifies on-chain

For every payment the backend reads the confirmed transaction itself (it never trusts the app) and checks:
1. it succeeded and is signed by the paying wallet;
2. the treasury received exactly the quoted USDC;
3. for SOL or token payments, the paying wallet sent at least the locked amount to the desk;
4. the memo is this payment's ID, so one transaction can't pay two payments.

Code: `backend/src/services/solana/verify.ts`.
