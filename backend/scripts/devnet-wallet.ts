/**
 * Permanent DEVNET test wallet for manual and automated testing.
 *
 *   npm run wallet:devnet                      # create (once) + show address and balances
 *   npm run wallet:devnet -- send <addr> sol 0.05
 *   npm run wallet:devnet -- send <addr> usdc 2
 *
 * The key lives OUTSIDE the repo at ~/.config/solupi/devnet-test-wallet.json (mode 600).
 * Devnet only: the script refuses to run against any other cluster.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createTransferCheckedInstruction, getAssociatedTokenAddressSync, createAssociatedTokenAccountIdempotentInstruction } from '@solana/spl-token';
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from '@solana/web3.js';

const DIR = join(homedir(), '.config', 'solupi');
const FILE = join(DIR, 'devnet-test-wallet.json');
const RPC = process.env.SOLANA_RPC_URL ?? 'https://api.devnet.solana.com';
const MINT = new PublicKey(process.env.USDC_MINT_ADDRESS ?? '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU');
const DECIMALS = Number(process.env.USDC_DECIMALS ?? 6);
const DEVNET_GENESIS = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';

function loadOrCreate(): Keypair {
  if (!existsSync(FILE)) {
    mkdirSync(DIR, { recursive: true, mode: 0o700 });
    writeFileSync(FILE, JSON.stringify([...Keypair.generate().secretKey]), { mode: 0o600 });
    console.log(`Created a new devnet test wallet at ${FILE}`);
  }
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(FILE, 'utf8'))));
}

async function balances(conn: Connection, owner: PublicKey) {
  const sol = (await conn.getBalance(owner)) / LAMPORTS_PER_SOL;
  const accts = await conn.getParsedTokenAccountsByOwner(owner, { mint: MINT });
  const usdc = accts.value.reduce((s, a) => s + (a.account.data.parsed.info.tokenAmount.uiAmount ?? 0), 0);
  return { sol, usdc };
}

async function main() {
  const conn = new Connection(RPC, 'confirmed');
  if ((await conn.getGenesisHash()) !== DEVNET_GENESIS) throw new Error(`Refusing to run: ${RPC} is not Solana devnet.`);
  const me = loadOrCreate();
  const [cmd, to, token, amount] = process.argv.slice(2);

  if (cmd === 'send') {
    if (!to || !token || !amount) throw new Error('Usage: send <address> <sol|usdc> <amount>');
    const dest = new PublicKey(to);
    const tx = new Transaction();
    if (token.toLowerCase() === 'sol') {
      tx.add(SystemProgram.transfer({ fromPubkey: me.publicKey, toPubkey: dest, lamports: Math.round(Number(amount) * LAMPORTS_PER_SOL) }));
    } else if (token.toLowerCase() === 'usdc') {
      const src = getAssociatedTokenAddressSync(MINT, me.publicKey);
      const dst = getAssociatedTokenAddressSync(MINT, dest);
      tx.add(createAssociatedTokenAccountIdempotentInstruction(me.publicKey, dst, dest, MINT));
      tx.add(createTransferCheckedInstruction(src, MINT, dst, me.publicKey, BigInt(Math.round(Number(amount) * 10 ** DECIMALS)), DECIMALS));
    } else throw new Error('Token must be sol or usdc');
    const sig = await sendAndConfirmTransaction(conn, tx, [me]);
    console.log(`Sent ${amount} ${token.toUpperCase()} to ${to}`);
    console.log(`https://explorer.solana.com/tx/${sig}?cluster=devnet`);
  }

  const b = await balances(conn, me.publicKey);
  console.log(`\nDevnet test wallet: ${me.publicKey.toBase58()}`);
  console.log(`Balance: ${b.sol} SOL · ${b.usdc} USDC`);
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
