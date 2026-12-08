import { Router } from 'express';

/**
 * Plain HTML terms and privacy pages (needed for a dApp Store listing). Static text, no tracking,
 * no scripts. Kept short and true to what this demo actually stores.
 */
const page = (title: string, body: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · SolUPI for Seeker</title>
<style>body{font:16px/1.55 system-ui,sans-serif;max-width:680px;margin:40px auto;padding:0 20px;color:#111}h1{font-size:24px}h2{font-size:18px;margin-top:28px}</style>
</head><body><h1>${title}</h1><p><em>SolUPI for Seeker · devnet demo · last updated 8 December 2026</em></p>${body}</body></html>`;

const TERMS = page(
  'Terms of use',
  `<p>SolUPI for Seeker is a hackathon demo that runs on <strong>Solana devnet</strong>. Devnet tokens have no value.</p>
<h2>What the app does</h2>
<p>It reads a UPI QR code, prices the amount in rupees with CoinGecko data, and asks your wallet to sign a devnet transaction. In judge mode the rupee payout to the merchant is <strong>simulated</strong>: no real rupees move.</p>
<h2>Your wallet</h2>
<p>Your wallet signs every transaction. SolUPI never holds your private keys and cannot move your funds without your signature.</p>
<h2>No warranty</h2>
<p>The demo is provided as is, without warranty of any kind. Prices and Spend Guard verdicts come from CoinGecko and can be wrong or delayed; they are information, not financial advice.</p>
<h2>Test funds</h2>
<p>The faucet sends devnet test tokens only, with limits and a cooldown. Don't use it to attack or overload the service.</p>`,
);

const PRIVACY = page(
  'Privacy',
  `<h2>What we store</h2>
<ul>
<li>Your <strong>public wallet address</strong>.</li>
<li>Your <strong>payment records</strong>: merchant name and UPI ID from the QR, amounts, the token used, status, and the Solana transaction signature.</li>
<li>Server logs for debugging (request paths and errors), kept briefly.</li>
</ul>
<h2>What we never store</h2>
<ul>
<li>Private keys or seed phrases. Your wallet keeps them.</li>
<li>Bank details, card numbers or UPI PINs.</li>
</ul>
<h2>Third parties</h2>
<p>Token prices and safety data come from CoinGecko. Your wallet address is sent to a Solana mainnet RPC only to check for a Seeker Genesis Token. Transactions are public on Solana devnet by nature.</p>
<h2>Deleting your data</h2>
<p>Open an issue on the project's GitHub repository with your wallet address and we will delete its payment records.</p>`,
);

export const legalRouter = Router();
legalRouter.get('/terms', (_req, res) => res.type('html').send(TERMS));
legalRouter.get('/privacy', (_req, res) => res.type('html').send(PRIVACY));
