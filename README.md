# SolUPI for Seeker

Scan any UPI QR in India and pay it with a Solana token, priced in rupees by Coingecko and signed with Mobile Wallet Adapter.

Built for **Long Tail: Seeker Mobile Apps with Coingecko Data** (Superteam × Coingecko, December 2026).

**What's real and what's simulated:** see [docs/REAL_VS_SIMULATED.md](docs/REAL_VS_SIMULATED.md). Payments run on Solana devnet; the rupee payout to the merchant is simulated in judge mode.

## What existed before the hackathon

The first commit (tag `pre-hackathon`) is SolUPI as it stood before 1 December 2026: the Expo app (UPI QR parsing, pay flow, design system) and the Express backend (payment state machine, devnet swap desk). It was built in October and November 2026.

Everything after that tag was built from 1 December 2026 onwards. The full list goes here before submission.
