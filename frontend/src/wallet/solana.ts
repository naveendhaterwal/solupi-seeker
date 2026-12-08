import { Connection, PublicKey, SystemProgram, Transaction, TransactionInstruction } from '@solana/web3.js';
import type { TransferInstructions } from '@/api/payments';
import { SOLANA_RPC_URL, SOLANA_WS_URL } from '@/config';

/** Provider-independent chain access: balances and transaction building. */
export const connection = new Connection(SOLANA_RPC_URL, { commitment: 'confirmed', wsEndpoint: SOLANA_WS_URL });

export const TOKEN_PROGRAM_ID = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const ASSOCIATED_TOKEN_PROGRAM_ID = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');
const MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
const LAMPORTS_PER_SOL = 1_000_000_000;

export function associatedTokenAddress(owner: PublicKey, mint: PublicKey) {
  return PublicKey.findProgramAddressSync([owner.toBuffer(), TOKEN_PROGRAM_ID.toBuffer(), mint.toBuffer()], ASSOCIATED_TOKEN_PROGRAM_ID)[0];
}

export type Balances = {
  /** Display value. The exact amount is `usdcBaseUnits`. */
  usdc: number;
  usdcBaseUnits: bigint;
  sol: number;
};

/** USDC = the configured mint only (never SOL), summed across the owner's token accounts. */
export async function getUsdcBalance(owner: string, mint: string, decimals: number) {
  const res = await connection.getParsedTokenAccountsByOwner(new PublicKey(owner), { mint: new PublicKey(mint) });
  const base = res.value.reduce((sum, a) => sum + BigInt(a.account.data.parsed.info.tokenAmount.amount as string), 0n);
  return { base, display: Number(base) / 10 ** decimals };
}

export async function getBalances(owner: string, mint: string, decimals: number): Promise<Balances> {
  const [usdc, lamports] = await Promise.all([getUsdcBalance(owner, mint, decimals), connection.getBalance(new PublicKey(owner))]);
  return { usdc: usdc.display, usdcBaseUnits: usdc.base, sol: lamports / LAMPORTS_PER_SOL };
}

function u64le(n: bigint) {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setBigUint64(0, n, true);
  return b;
}

/**
 * USDC transfer exactly as the backend specified it (amount in base units, mint,
 * treasury, memo = payment ID). Built from raw instructions to keep spl-token out of the bundle.
 */
export async function buildUsdcTransfer(ownerAddress: string, t: TransferInstructions): Promise<Transaction> {
  const owner = new PublicKey(ownerAddress);
  const mint = new PublicKey(t.mint);
  const recipient = new PublicKey(t.recipient);
  const source = associatedTokenAddress(owner, mint);
  const destination = associatedTokenAddress(recipient, mint);
  const amount = BigInt(t.amount); // integer base units from the server, never a float

  const tx = new Transaction();
  // Creates the treasury's USDC account only if it doesn't exist yet (no-op otherwise).
  tx.add(
    new TransactionInstruction({
      programId: ASSOCIATED_TOKEN_PROGRAM_ID,
      keys: [
        { pubkey: owner, isSigner: true, isWritable: true },
        { pubkey: destination, isSigner: false, isWritable: true },
        { pubkey: recipient, isSigner: false, isWritable: false },
        { pubkey: mint, isSigner: false, isWritable: false },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
        { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      ],
      data: Buffer.from([1]), // CreateIdempotent
    }),
  );
  // SPL Token TransferChecked (instruction 12): amount + decimals are checked on-chain.
  tx.add(
    new TransactionInstruction({
      programId: TOKEN_PROGRAM_ID,
      keys: [
        { pubkey: source, isSigner: false, isWritable: true },
        { pubkey: mint, isSigner: false, isWritable: false },
        { pubkey: destination, isSigner: false, isWritable: true },
        { pubkey: owner, isSigner: true, isWritable: false },
      ],
      data: Buffer.from([12, ...u64le(amount), t.decimals]),
    }),
  );
  // Ties this transfer to one payment, so it can't be replayed for another.
  tx.add(new TransactionInstruction({ programId: MEMO_PROGRAM_ID, keys: [{ pubkey: owner, isSigner: true, isWritable: false }], data: Buffer.from(t.memo, 'utf8') }));

  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
  tx.feePayer = owner;
  tx.recentBlockhash = blockhash;
  tx.lastValidBlockHeight = lastValidBlockHeight;
  return tx;
}

/** Rough fee floor: a signature fee plus headroom for the treasury ATA's rent on first use. */
export const MIN_SOL_FOR_FEES = 0.0025;

/**
 * A plain wallet-to-wallet send (Wallet → Send). USDC creates the recipient's
 * token account if needed; SOL is a system transfer. Amounts are integer base units.
 */
export async function buildSend(ownerAddress: string, to: string, token: 'USDC' | 'SOL', baseUnits: bigint, usdc: { mint: string; decimals: number }): Promise<Transaction> {
  const owner = new PublicKey(ownerAddress);
  const recipient = new PublicKey(to);
  const tx = new Transaction();
  if (token === 'SOL') {
    tx.add(SystemProgram.transfer({ fromPubkey: owner, toPubkey: recipient, lamports: baseUnits }));
  } else {
    const mint = new PublicKey(usdc.mint);
    const source = associatedTokenAddress(owner, mint);
    const destination = associatedTokenAddress(recipient, mint);
    tx.add(
      new TransactionInstruction({
        programId: ASSOCIATED_TOKEN_PROGRAM_ID,
        keys: [
          { pubkey: owner, isSigner: true, isWritable: true },
          { pubkey: destination, isSigner: false, isWritable: true },
          { pubkey: recipient, isSigner: false, isWritable: false },
          { pubkey: mint, isSigner: false, isWritable: false },
          { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
          { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
        ],
        data: Buffer.from([1]), // CreateIdempotent
      }),
      new TransactionInstruction({
        programId: TOKEN_PROGRAM_ID,
        keys: [
          { pubkey: source, isSigner: false, isWritable: true },
          { pubkey: mint, isSigner: false, isWritable: false },
          { pubkey: destination, isSigner: false, isWritable: true },
          { pubkey: owner, isSigner: true, isWritable: false },
        ],
        data: Buffer.from([12, ...u64le(baseUnits), usdc.decimals]),
      }),
    );
  }
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
  tx.feePayer = owner;
  tx.recentBlockhash = blockhash;
  tx.lastValidBlockHeight = lastValidBlockHeight;
  return tx;
}

/** "1.5" → 1500000n for 6 decimals. String maths, so no float rounding. */
export function toBaseUnits(amount: string, decimals: number): bigint {
  const [i = '0', f = ''] = amount.trim().split('.');
  return BigInt(i || '0') * 10n ** BigInt(decimals) + BigInt((f + '0'.repeat(decimals)).slice(0, decimals) || '0');
}


