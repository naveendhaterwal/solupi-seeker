/**
 * One-off: creates the devnet stand-in mints for BONK, JUP and SKR (6 decimals).
 * Mint authority = the faucet wallet, so /api/faucet can mint test tokens on demand.
 * Prints only public mint addresses. Run: npx tsx --env-file=.env scripts/create-test-tokens.ts
 */
import fs from 'node:fs';
import { createMint } from '@solana/spl-token';
import { Connection, Keypair } from '@solana/web3.js';

const rpc = process.env.SOLANA_RPC_URL!;
if (process.env.SOLANA_NETWORK !== 'devnet') throw new Error('devnet only');
const content = process.env.FAUCET_KEYPAIR ?? fs.readFileSync(process.env.FAUCET_KEYPAIR_PATH!, 'utf8');
const funder = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(content) as number[]));
const conn = new Connection(rpc, 'confirmed');

for (const symbol of ['BONK', 'JUP', 'SKR']) {
  const mint = await createMint(conn, funder, funder.publicKey, null, 6);
  console.log(`${symbol} ${mint.toBase58()}`);
}
