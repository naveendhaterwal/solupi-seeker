/**
 * Real devnet end-to-end test of Solana verification.
 *
 *   npm run test:devnet -- setup   # keypairs, airdrop, test mint (6 decimals) → prints env for the server
 *   npm run test:devnet -- run     # needs the API running with that env
 *
 * Throwaway devnet keypairs live in E2E_DIR (default: ./.e2e, gitignored). They hold
 * test tokens only; production keys never touch this script.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  createMint,
  createTransferCheckedInstruction,
  getOrCreateAssociatedTokenAccount,
  mintTo,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token';
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, Transaction, TransactionInstruction, sendAndConfirmTransaction } from '@solana/web3.js';

const DIR = process.env.E2E_DIR ?? '.e2e';
const API = process.env.E2E_API ?? 'http://localhost:4000/api';
const RPC = process.env.SOLANA_RPC_URL ?? 'https://api.devnet.solana.com';
const MEMO = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
const conn = new Connection(RPC, 'confirmed');

function key(name: string): Keypair {
  const file = join(DIR, `${name}.json`);
  if (!existsSync(file)) writeFileSync(file, JSON.stringify([...Keypair.generate().secretKey]), { mode: 0o600 });
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(file, 'utf8'))));
}

type State = { mint: string; otherMint: string };
const stateFile = () => join(DIR, 'state.json');

async function setup() {
  mkdirSync(DIR, { recursive: true });
  const payer = key('sender');
  const treasury = key('treasury');
  const outsider = key('outsider');

  if ((await conn.getBalance(payer.publicKey)) < 0.03 * LAMPORTS_PER_SOL) {
    console.log('Airdropping 1 SOL to', payer.publicKey.toBase58());
    const sig = await conn.requestAirdrop(payer.publicKey, LAMPORTS_PER_SOL);
    await conn.confirmTransaction(sig, 'confirmed');
  }
  console.log('Sender SOL:', (await conn.getBalance(payer.publicKey)) / LAMPORTS_PER_SOL);

  const mint = await createMint(conn, payer, payer.publicKey, null, 6);
  const otherMint = await createMint(conn, payer, payer.publicKey, null, 6);
  for (const m of [mint, otherMint]) {
    const src = await getOrCreateAssociatedTokenAccount(conn, payer, m, payer.publicKey);
    await mintTo(conn, payer, m, src.address, payer, 100_000_000n); // 100 tokens
    await getOrCreateAssociatedTokenAccount(conn, payer, m, treasury.publicKey);
    await getOrCreateAssociatedTokenAccount(conn, payer, m, outsider.publicKey);
  }
  writeFileSync(stateFile(), JSON.stringify({ mint: mint.toBase58(), otherMint: otherMint.toBase58() } satisfies State));
  console.log(`\nStart the API with:\n  USDC_MINT_ADDRESS=${mint.toBase58()} SOLANA_TREASURY_ADDRESS=${treasury.publicKey.toBase58()} npm start\n`);
}

// ── run ───────────────────────────────────────────────────

type Dto = { paymentId: string; status: string; failureReason: string | null; upiUri: string | null; upiReference: string | null; transfer: { mint: string; amount: string; recipient: string; memo: string; decimals: number } | null };

async function api(method: string, path: string, body?: unknown): Promise<{ status: number; json: any }> {
  const res = await fetch(API + path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, json: res.status === 204 ? null : await res.json() };
}

async function createPayment(wallet: string, inrAmount = 1000): Promise<Dto> {
  const r = await api('POST', '/payments', { merchantName: 'SolUPI Cafe', merchantUpi: 'merchant@upi', inrAmount, walletAddress: wallet });
  if (r.status !== 201) throw new Error(`create failed ${JSON.stringify(r.json)}`);
  return r.json;
}

/** Sends a USDC-style transferChecked + memo, with overrides to break one rule at a time. */
async function pay(p: Dto, o: { amount?: bigint; to?: PublicKey; mint?: string; memo?: string | null; skipPreflight?: boolean } = {}) {
  const sender = key('sender');
  const t = p.transfer!;
  const mint = new PublicKey(o.mint ?? t.mint);
  const to = o.to ?? new PublicKey(t.recipient);
  const tx = new Transaction().add(
    createTransferCheckedInstruction(
      getAssociatedTokenAddressSync(mint, sender.publicKey),
      mint,
      getAssociatedTokenAddressSync(mint, to),
      sender.publicKey,
      o.amount ?? BigInt(t.amount),
      t.decimals,
    ),
  );
  if (o.memo !== null) tx.add(new TransactionInstruction({ programId: MEMO, keys: [], data: Buffer.from(o.memo ?? t.memo, 'utf8') }));
  if (o.skipPreflight) {
    tx.feePayer = sender.publicKey;
    tx.recentBlockhash = (await conn.getLatestBlockhash()).blockhash;
    tx.sign(sender);
    const sig = await conn.sendRawTransaction(tx.serialize(), { skipPreflight: true });
    // A failed transaction still lands on-chain; web3.js reports that by throwing.
    await conn.confirmTransaction(sig, 'confirmed').catch(() => {});
    return sig;
  }
  return sendAndConfirmTransaction(conn, tx, [sender], { commitment: 'confirmed' });
}

async function waitFor(id: string, until: (s: string) => boolean, timeoutMs = 60_000): Promise<Dto> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const { json } = await api('GET', `/payments/${id}`);
    if (until(json.status) || Date.now() > end) return json;
    await new Promise((r) => setTimeout(r, 1500));
  }
}

let failures = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  console.log(`${cond ? '✔' : '✘'} ${name}${cond ? '' : ' — ' + JSON.stringify(detail)}`);
  if (!cond) failures++;
}

async function expectRejected(name: string, code: string, make: () => Promise<{ p: Dto; sig: string }>) {
  const { p, sig } = await make();
  await api('POST', `/payments/${p.paymentId}/solana`, { signature: sig });
  const done = await waitFor(p.paymentId, (s) => s !== 'SOLANA_PENDING');
  const { json } = await api('GET', `/payments/${p.paymentId}`);
  const verdict = json.events?.find((e: { to: string }) => e.to === 'SOLANA_FAILED')?.note;
  check(`rejects ${name} (${code})`, done.status === 'SOLANA_FAILED' && verdict === code, { status: done.status, verdict, reason: done.failureReason });
}

async function run() {
  const st = JSON.parse(readFileSync(stateFile(), 'utf8')) as State;
  const sender = key('sender').publicKey.toBase58();
  // Each run spends ~56 test tokens; top up so runs are repeatable.
  for (const m of [st.mint, st.otherMint]) {
    const ata = getAssociatedTokenAddressSync(new PublicKey(m), key('sender').publicKey);
    const bal = BigInt((await conn.getTokenAccountBalance(ata)).value.amount);
    if (bal < 100_000_000n) await mintTo(conn, key('sender'), new PublicKey(m), ata, key('sender'), 100_000_000n - bal);
  }
  const outsider = key('outsider');

  // Happy path
  const p = await createPayment(sender);
  check('quote: ₹1,000 → 11.18 USDC = 11180000 base units', p.transfer?.amount === '11180000', p.transfer);
  const sig = await pay(p);
  console.log('  devnet tx:', `https://explorer.solana.com/tx/${sig}?cluster=devnet`);
  const sub = await api('POST', `/payments/${p.paymentId}/solana`, { signature: sig });
  check('signature accepted (202, SOLANA_PENDING)', sub.status === 202 && sub.json.status === 'SOLANA_PENDING', sub);
  const again = await api('POST', `/payments/${p.paymentId}/solana`, { signature: sig });
  check('same signature twice is idempotent', again.status === 202 && again.json.paymentId === p.paymentId, again);
  const waiting = await waitFor(p.paymentId, (s) => s === 'WAITING_FOR_UPI' || s.endsWith('FAILED'));
  check('verified → UPI link → message → WAITING_FOR_UPI', waiting.status === 'WAITING_FOR_UPI', waiting);
  check('UPI link generated server-side', waiting.upiUri?.startsWith('upi://pay?pa=merchant%40upi') === true, waiting.upiUri);

  const reuse = await createPayment(sender);
  const replay = await api('POST', `/payments/${reuse.paymentId}/solana`, { signature: sig });
  check('same transaction cannot pay a second payment (409)', replay.status === 409 && replay.json.error.code === 'SIGNATURE_ALREADY_USED', replay);
  await api('POST', `/payments/${reuse.paymentId}/cancel`);

  const done = await api('POST', `/payments/${p.paymentId}/demo/confirm-upi`);
  check('DEMO UPI confirmation → COMPLETED, labelled demo', done.json.status === 'COMPLETED' && done.json.upiConfirmationSource === 'demo', done.json);
  const twice = await api('POST', `/payments/${p.paymentId}/demo/confirm-upi`);
  check('cannot complete twice (409)', twice.status === 409, twice);

  // Rejections: each breaks exactly one rule
  await expectRejected('wrong amount', 'WRONG_AMOUNT', async () => {
    const q = await createPayment(sender);
    return { p: q, sig: await pay(q, { amount: BigInt(q.transfer!.amount) - 10_000n }) };
  });
  await expectRejected('wrong recipient', 'WRONG_RECIPIENT', async () => {
    const q = await createPayment(sender);
    return { p: q, sig: await pay(q, { to: outsider.publicKey }) };
  });
  await expectRejected('wrong token', 'WRONG_MINT', async () => {
    const q = await createPayment(sender);
    return { p: q, sig: await pay(q, { mint: st.otherMint }) };
  });
  await expectRejected('wrong sender', 'WRONG_SENDER', async () => {
    const q = await createPayment(outsider.publicKey.toBase58()); // payment belongs to another wallet
    return { p: q, sig: await pay(q) };
  });
  await expectRejected('missing memo', 'MISSING_MEMO', async () => {
    const q = await createPayment(sender);
    return { p: q, sig: await pay(q, { memo: null }) };
  });
  await expectRejected('failed transaction', 'TX_FAILED', async () => {
    const q = await createPayment(sender);
    return { p: q, sig: await pay(q, { amount: 10_000_000_000n, skipPreflight: true }) }; // more than the balance
  });

  console.log(failures ? `\n${failures} check(s) failed` : '\nAll devnet checks passed');
  process.exit(failures ? 1 : 0);
}

const cmd = process.argv[2];
if (cmd === 'setup') await setup();
else if (cmd === 'run') await run();
else console.log('usage: devnet-e2e.ts setup|run');
