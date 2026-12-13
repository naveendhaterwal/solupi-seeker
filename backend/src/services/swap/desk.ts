import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from '@solana/web3.js';
import { env } from '../../config/env.js';
import { HttpError } from '../../utils/errors.js';
import { getInrPrice } from '../market/coingecko.js';
import { backupUsdPrice, rememberUsdPrice } from '../market/backupPrice.js';
import { findTestToken } from '../market/testTokens.js';
import {
  DEVNET_USDC_MINT,
  SOL_MINT,
  getQuote,
  type JupiterQuoteResponse,
} from './jupiter.js';
import { solanaConnection } from '../solana/rpcPool.js';

export const TOKEN_PROGRAM_ID = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
export const ASSOCIATED_TOKEN_PROGRAM_ID = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');
export const MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');

export function associatedTokenAddress(owner: PublicKey, mint: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [owner.toBuffer(), TOKEN_PROGRAM_ID.toBuffer(), mint.toBuffer()],
    ASSOCIATED_TOKEN_PROGRAM_ID,
  )[0];
}

function u64le(n: bigint): Uint8Array {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setBigUint64(0, n, true);
  return b;
}

let cachedDeskKeypair: Keypair | null = null;

export function isDeskEnabled(): boolean {
  return env.SOLANA_NETWORK === 'devnet' && Boolean(env.SWAP_DESK_KEYPAIR || env.SWAP_DESK_KEYPAIR_PATH);
}

/** Loads the desk keypair without ever printing or logging the secret. */
export function getDeskKeypair(): Keypair {
  if (!isDeskEnabled()) {
    throw new HttpError(503, 'SWAP_UNAVAILABLE', 'Devnet swap desk is not available');
  }
  if (!cachedDeskKeypair) {
    try {
      // Hosted: the key is an env secret. Local: a file under ~/.config/solupi/.
      const content = env.SWAP_DESK_KEYPAIR ?? fs.readFileSync(env.SWAP_DESK_KEYPAIR_PATH!, 'utf8');
      const secret = Uint8Array.from(JSON.parse(content) as number[]);
      cachedDeskKeypair = Keypair.fromSecretKey(secret);
    } catch (err) {
      throw new HttpError(503, 'SWAP_UNAVAILABLE', 'Could not load swap desk keypair', err);
    }
  }
  if (!cachedDeskKeypair) {
    throw new HttpError(503, 'SWAP_UNAVAILABLE', 'Devnet swap desk is not available');
  }
  return cachedDeskKeypair;
}

export type SwapQuoteResult = {
  quoteId: string;
  inAmount: string;
  outAmount: string;
  feeAmount: string;
  price: number;
  priceImpactPct: number;
  networkFeeLamports: number;
  accountSetupLamports: number;
  expiresAt: number;
  txBase64: string;
};

export type BuildSwapTxParams = {
  wallet: string;
  inMint: string;
  outMint: string;
  inAmount: string | bigint | number;
  connectionOverride?: Connection;
  deskKeypairOverride?: Keypair;
  getQuoteFn?: (
    inMint: string,
    outMint: string,
    amountBase: string | number | bigint,
    swapMode?: 'ExactIn' | 'ExactOut',
  ) => Promise<JupiterQuoteResponse>;
};

/** Normalizes token mint string to canonical devnet mint address */
export function normalizeMint(mint: string): string {
  if (mint === 'SOL' || mint === SOL_MINT) return SOL_MINT;
  if (mint === 'USDC' || mint === DEVNET_USDC_MINT) return DEVNET_USDC_MINT;
  return mint;
}

/**
 * Builds an atomic devnet swap transaction:
 * - Quotes through Jupiter mainnet
 * - Deducts 0.5% SolUPI swap fee floored
 * - Enforces desk liquidity and 5 USDC input cap
 * - Both legs in 1 legacy transaction, feePayer = user
 * - Partially signed by swap desk
 */
export async function buildSwapTx(params: BuildSwapTxParams): Promise<SwapQuoteResult> {
  const deskKp = params.deskKeypairOverride ?? getDeskKeypair();
  const conn = params.connectionOverride ?? solanaConnection();
  const quoteFn = params.getQuoteFn ?? getQuote;

  const inMint = normalizeMint(params.inMint);
  const outMint = normalizeMint(params.outMint);
  const inAmountBig = BigInt(params.inAmount.toString());

  if (inAmountBig <= 0n) {
    throw new HttpError(400, 'INVALID_AMOUNT', 'Amount must be greater than zero');
  }

  const isSolToUsdc = inMint === SOL_MINT && outMint === DEVNET_USDC_MINT;
  const isUsdcToSol = inMint === DEVNET_USDC_MINT && outMint === SOL_MINT;

  if (!isSolToUsdc && !isUsdcToSol) {
    throw new HttpError(400, 'INVALID_PAIR', 'Only SOL <-> USDC swaps are supported on devnet');
  }

  // Step 1: Jupiter quote
  const jupQuote = await quoteFn(inMint, outMint, inAmountBig.toString(), 'ExactIn');
  const rawOutAmount = BigInt(jupQuote.outAmount);

  // 0.5% SolUPI swap fee (floored)
  const feeAmount = (rawOutAmount * 5n) / 1000n;
  const outAmount = rawOutAmount - feeAmount;

  // Step 3: Cap: input worth <= 5 USDC
  // 5 USDC = 5,000,000 base units (6 decimals)
  const USDC_5_CAP = 5_000_000n;
  if (isUsdcToSol && inAmountBig > USDC_5_CAP) {
    throw new HttpError(400, 'SWAP_TOO_LARGE', 'Swap input exceeds 5 USDC cap');
  }
  if (isSolToUsdc && rawOutAmount > USDC_5_CAP) {
    throw new HttpError(400, 'SWAP_TOO_LARGE', 'Swap input exceeds 5 USDC cap');
  }

  // Step 2: Desk liquidity check
  const usdcMintPubkey = new PublicKey(DEVNET_USDC_MINT);
  if (isSolToUsdc) {
    // Desk sends USDC
    const deskUsdcAta = associatedTokenAddress(deskKp.publicKey, usdcMintPubkey);
    try {
      const ataBalance = await conn.getTokenAccountBalance(deskUsdcAta);
      const deskAvailable = ataBalance?.value?.amount ? BigInt(ataBalance.value.amount) : 0n;
      if (deskAvailable < outAmount) {
        throw new HttpError(409, 'DESK_LIQUIDITY', 'Insufficient desk liquidity');
      }
    } catch (err) {
      if (err instanceof HttpError) throw err;
      throw new HttpError(409, 'DESK_LIQUIDITY', 'Insufficient desk liquidity', err);
    }
  } else {
    // Desk sends SOL
    try {
      const deskLamports = BigInt(await conn.getBalance(deskKp.publicKey));
      if (deskLamports < outAmount) {
        throw new HttpError(409, 'DESK_LIQUIDITY', 'Insufficient desk liquidity');
      }
    } catch (err) {
      if (err instanceof HttpError) throw err;
      throw new HttpError(409, 'DESK_LIQUIDITY', 'Insufficient desk liquidity', err);
    }
  }

  // Step 4: Build one legacy transaction
  let userPubkey: PublicKey;
  try {
    userPubkey = new PublicKey(params.wallet);
  } catch {
    throw new HttpError(400, 'INVALID_REQUEST', 'Invalid wallet address');
  }
  // If the desk were the "user", it would sign every leg and the fee, so anyone could submit the tx and drain desk SOL.
  if (userPubkey.equals(deskKp.publicKey)) {
    throw new HttpError(400, 'INVALID_REQUEST', 'Wallet cannot be the swap desk');
  }
  const tx = new Transaction();
  tx.feePayer = userPubkey;

  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed');
  tx.recentBlockhash = blockhash;
  tx.lastValidBlockHeight = lastValidBlockHeight;

  const quoteId = randomUUID();

  if (isSolToUsdc) {
    // Leg 1: user SOL -> desk
    tx.add(
      SystemProgram.transfer({
        fromPubkey: userPubkey,
        toPubkey: deskKp.publicKey,
        lamports: inAmountBig,
      }),
    );

    // Create user's USDC ATA idempotently (user pays rent)
    const userUsdcAta = associatedTokenAddress(userPubkey, usdcMintPubkey);
    tx.add(
      new TransactionInstruction({
        programId: ASSOCIATED_TOKEN_PROGRAM_ID,
        keys: [
          { pubkey: userPubkey, isSigner: true, isWritable: true },
          { pubkey: userUsdcAta, isSigner: false, isWritable: true },
          { pubkey: userPubkey, isSigner: false, isWritable: false },
          { pubkey: usdcMintPubkey, isSigner: false, isWritable: false },
          { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
          { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
        ],
        data: Buffer.from([1]), // CreateIdempotent
      }),
    );

    // Leg 2: desk USDC -> user
    const deskUsdcAta = associatedTokenAddress(deskKp.publicKey, usdcMintPubkey);
    tx.add(
      new TransactionInstruction({
        programId: TOKEN_PROGRAM_ID,
        keys: [
          { pubkey: deskUsdcAta, isSigner: false, isWritable: true },
          { pubkey: usdcMintPubkey, isSigner: false, isWritable: false },
          { pubkey: userUsdcAta, isSigner: false, isWritable: true },
          { pubkey: deskKp.publicKey, isSigner: true, isWritable: false },
        ],
        data: Buffer.from([12, ...u64le(outAmount), 6]), // TransferChecked
      }),
    );

    // Memo
    tx.add(
      new TransactionInstruction({
        programId: MEMO_PROGRAM_ID,
        keys: [{ pubkey: userPubkey, isSigner: true, isWritable: false }],
        data: Buffer.from(`swap:${quoteId}`, 'utf8'),
      }),
    );
  } else {
    // isUsdcToSol:
    // Create desk's USDC ATA idempotently if needed (user pays rent)
    const deskUsdcAta = associatedTokenAddress(deskKp.publicKey, usdcMintPubkey);
    tx.add(
      new TransactionInstruction({
        programId: ASSOCIATED_TOKEN_PROGRAM_ID,
        keys: [
          { pubkey: userPubkey, isSigner: true, isWritable: true },
          { pubkey: deskUsdcAta, isSigner: false, isWritable: true },
          { pubkey: deskKp.publicKey, isSigner: false, isWritable: false },
          { pubkey: usdcMintPubkey, isSigner: false, isWritable: false },
          { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
          { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
        ],
        data: Buffer.from([1]), // CreateIdempotent
      }),
    );

    // Leg 1: user USDC -> desk
    const userUsdcAta = associatedTokenAddress(userPubkey, usdcMintPubkey);
    tx.add(
      new TransactionInstruction({
        programId: TOKEN_PROGRAM_ID,
        keys: [
          { pubkey: userUsdcAta, isSigner: false, isWritable: true },
          { pubkey: usdcMintPubkey, isSigner: false, isWritable: false },
          { pubkey: deskUsdcAta, isSigner: false, isWritable: true },
          { pubkey: userPubkey, isSigner: true, isWritable: false },
        ],
        data: Buffer.from([12, ...u64le(inAmountBig), 6]), // TransferChecked
      }),
    );

    // Leg 2: desk SOL -> user
    tx.add(
      SystemProgram.transfer({
        fromPubkey: deskKp.publicKey,
        toPubkey: userPubkey,
        lamports: outAmount,
      }),
    );

    // Memo
    tx.add(
      new TransactionInstruction({
        programId: MEMO_PROGRAM_ID,
        keys: [{ pubkey: userPubkey, isSigner: true, isWritable: false }],
        data: Buffer.from(`swap:${quoteId}`, 'utf8'),
      }),
    );
  }

  // Step 5: The desk signs with partialSign
  tx.partialSign(deskKp);

  const txBase64 = tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64');
  const expiresAt = Date.now() + 30_000; // <= 30 seconds

  // Network fee & account setup lamports
  let networkFeeLamports = 10000;
  try {
    if (typeof conn.getFeeForMessage === 'function') {
      const feeRes = await conn.getFeeForMessage(tx.compileMessage(), 'confirmed');
      if (typeof feeRes?.value === 'number') {
        networkFeeLamports = feeRes.value;
      }
    }
  } catch {
    networkFeeLamports = 10000;
  }

  let accountSetupLamports = 0;
  if (isSolToUsdc) {
    try {
      const userUsdcAta = associatedTokenAddress(userPubkey, usdcMintPubkey);
      let ataExists = false;
      if (typeof conn.getAccountInfo === 'function') {
        const ataInfo = await conn.getAccountInfo(userUsdcAta);
        ataExists = ataInfo !== null;
      }
      if (!ataExists) {
        if (typeof conn.getMinimumBalanceForRentExemption === 'function') {
          accountSetupLamports = await conn.getMinimumBalanceForRentExemption(165);
        } else {
          accountSetupLamports = 2039280;
        }
      }
    } catch {
      accountSetupLamports = 0;
    }
  }

  // Calculate rate for display
  let price = 0;
  if (isSolToUsdc) {
    // USDC per SOL
    const inSol = Number(inAmountBig) / 1e9;
    const outUsdc = Number(outAmount) / 1e6;
    price = inSol > 0 ? Math.round((outUsdc / inSol) * 100) / 100 : 0;
  } else {
    // SOL per USDC
    const inUsdc = Number(inAmountBig) / 1e6;
    const outSol = Number(outAmount) / 1e9;
    price = inUsdc > 0 ? Math.round((outSol / inUsdc) * 1e6) / 1e6 : 0;
  }

  const priceImpactPct = typeof jupQuote.priceImpactPct === 'number' ? jupQuote.priceImpactPct : 0;

  return {
    quoteId,
    inAmount: inAmountBig.toString(),
    outAmount: outAmount.toString(),
    feeAmount: feeAmount.toString(),
    price,
    priceImpactPct,
    networkFeeLamports,
    accountSetupLamports,
    expiresAt,
    txBase64,
  };
}

export type BuildPayWithSolTxParams = {
  paymentId: string;
  payerWallet: string;
  usdcAmountBase: bigint;
  /** Desk fee in parts per thousand; default 5 (0.5%). 0 for Seeker Genesis Token holders. */
  feePerMille?: bigint;
  connectionOverride?: Connection;
  deskKeypairOverride?: Keypair;
  treasuryAddressOverride?: string;
  getQuoteFn?: (
    inMint: string,
    outMint: string,
    amountBase: string | number | bigint,
    swapMode?: 'ExactIn' | 'ExactOut',
  ) => Promise<JupiterQuoteResponse>;
};

export type PayWithSolResult = {
  solAmount: string; // lamports base units as string
  txBase64: string;
};

/**
 * Builds an atomic devnet transaction for paying with SOL:
 * - Quotes through Jupiter ExactOut: user SOL -> desk for usdcAmount + 0.5% swap fee
 * - Leg 1: user SOL -> desk
 * - Leg 2: desk USDC -> treasury (exact usdcAmount)
 * - Leg 3: memo = payment ID
 * - feePayer = user, partially signed by desk
 */
export async function buildPayWithSolTx(params: BuildPayWithSolTxParams): Promise<PayWithSolResult> {
  const deskKp = params.deskKeypairOverride ?? getDeskKeypair();
  const conn = params.connectionOverride ?? solanaConnection();
  const quoteFn = params.getQuoteFn ?? getQuote;
  const treasuryAddr = params.treasuryAddressOverride ?? env.SOLANA_TREASURY_ADDRESS;

  if (!treasuryAddr) {
    throw new HttpError(503, 'NOT_CONFIGURED', 'SOLANA_TREASURY_ADDRESS is not configured');
  }

  let userPubkey: PublicKey;
  try {
    userPubkey = new PublicKey(params.payerWallet);
  } catch {
    throw new HttpError(400, 'INVALID_REQUEST', 'Invalid wallet address');
  }

  if (userPubkey.equals(deskKp.publicKey)) {
    throw new HttpError(400, 'INVALID_REQUEST', 'Wallet cannot be the swap desk');
  }

  const usdcAmountBase = params.usdcAmountBase;
  if (usdcAmountBase <= 0n) {
    throw new HttpError(400, 'INVALID_AMOUNT', 'Amount must be greater than zero');
  }

  // SolUPI swap fee (floored): 0.5% by default, 0 for Seeker owners
  const swapFeeUsdc = (usdcAmountBase * (params.feePerMille ?? 5n)) / 1000n;
  const totalUsdcNeeded = usdcAmountBase + swapFeeUsdc;

  // Cap: input worth <= 5 USDC
  const USDC_5_CAP = 5_000_000n;
  if (totalUsdcNeeded > USDC_5_CAP) {
    throw new HttpError(400, 'SWAP_TOO_LARGE', 'Payment exceeds 5 USDC swap desk cap');
  }

  // Desk USDC liquidity check
  const usdcMintPubkey = new PublicKey(DEVNET_USDC_MINT);
  const deskUsdcAta = associatedTokenAddress(deskKp.publicKey, usdcMintPubkey);
  try {
    const ataBalance = await conn.getTokenAccountBalance(deskUsdcAta);
    const deskAvailable = ataBalance?.value?.amount ? BigInt(ataBalance.value.amount) : 0n;
    if (deskAvailable < usdcAmountBase) {
      throw new HttpError(409, 'DESK_LIQUIDITY', 'Insufficient desk liquidity');
    }
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(409, 'DESK_LIQUIDITY', 'Insufficient desk liquidity', err);
  }

  // ExactOut Jupiter quote
  const jupQuote = await quoteFn(SOL_MINT, DEVNET_USDC_MINT, totalUsdcNeeded.toString(), 'ExactOut');
  const solAmountLamports = BigInt(jupQuote.inAmount);

  const txBase64 = await assemblePayWithSolTx({
    paymentId: params.paymentId,
    userPubkey,
    deskKp,
    conn,
    treasuryAddr,
    solAmountLamports,
    usdcAmountBase,
  });

  return {
    solAmount: solAmountLamports.toString(),
    txBase64,
  };
}

type AssemblePayWithSolArgs = {
  paymentId: string;
  userPubkey: PublicKey;
  deskKp: Keypair;
  conn: Connection;
  treasuryAddr: string;
  solAmountLamports: bigint;
  usdcAmountBase: bigint;
};

/** The atomic pay-with-SOL transaction for an already-priced payment, desk-signed. */
async function assemblePayWithSolTx(a: AssemblePayWithSolArgs): Promise<string> {
  const { userPubkey, deskKp, conn, solAmountLamports, usdcAmountBase } = a;
  const usdcMintPubkey = new PublicKey(DEVNET_USDC_MINT);
  const deskUsdcAta = associatedTokenAddress(deskKp.publicKey, usdcMintPubkey);
  // Build atomic legacy transaction (fresh blockhash every call: a blockhash is only valid ~60-90 s)
  const tx = new Transaction();
  tx.feePayer = userPubkey;

  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed');
  tx.recentBlockhash = blockhash;
  tx.lastValidBlockHeight = lastValidBlockHeight;

  // Leg 1: user SOL -> desk
  tx.add(
    SystemProgram.transfer({
      fromPubkey: userPubkey,
      toPubkey: deskKp.publicKey,
      lamports: solAmountLamports,
    }),
  );

  // Leg 2: desk USDC -> treasury, exact usdcAmount
  const treasuryPubkey = new PublicKey(a.treasuryAddr);
  const treasuryUsdcAta = associatedTokenAddress(treasuryPubkey, usdcMintPubkey);

  // Create treasury USDC ATA idempotently if needed (user pays rent)
  tx.add(
    new TransactionInstruction({
      programId: ASSOCIATED_TOKEN_PROGRAM_ID,
      keys: [
        { pubkey: userPubkey, isSigner: true, isWritable: true },
        { pubkey: treasuryUsdcAta, isSigner: false, isWritable: true },
        { pubkey: treasuryPubkey, isSigner: false, isWritable: false },
        { pubkey: usdcMintPubkey, isSigner: false, isWritable: false },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
        { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      ],
      data: Buffer.from([1]), // CreateIdempotent
    }),
  );

  tx.add(
    new TransactionInstruction({
      programId: TOKEN_PROGRAM_ID,
      keys: [
        { pubkey: deskUsdcAta, isSigner: false, isWritable: true },
        { pubkey: usdcMintPubkey, isSigner: false, isWritable: false },
        { pubkey: treasuryUsdcAta, isSigner: false, isWritable: true },
        { pubkey: deskKp.publicKey, isSigner: true, isWritable: false },
      ],
      data: Buffer.from([12, ...u64le(usdcAmountBase), 6]), // TransferChecked
    }),
  );

  // Leg 3: memo = payment ID
  tx.add(
    new TransactionInstruction({
      programId: MEMO_PROGRAM_ID,
      keys: [{ pubkey: userPubkey, isSigner: true, isWritable: false }],
      data: Buffer.from(a.paymentId, 'utf8'),
    }),
  );

  // Desk partially signs
  tx.partialSign(deskKp);

  return tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64');
}

/**
 * Rebuilds the transaction for a SOL payment at signing time, at the SOL amount locked when the
 * payment was created (the user's quote). Only the payer can sign it (they are the fee payer and
 * the SOL sender), so handing it to any caller leaks nothing.
 */
export async function rebuildPayWithSolTx(params: {
  paymentId: string;
  payerWallet: string;
  solAmountLamports: bigint;
  usdcAmountBase: bigint;
  connectionOverride?: Connection;
  deskKeypairOverride?: Keypair;
  treasuryAddressOverride?: string;
}): Promise<string> {
  const deskKp = params.deskKeypairOverride ?? getDeskKeypair();
  const conn = params.connectionOverride ?? solanaConnection();
  const treasuryAddr = params.treasuryAddressOverride ?? env.SOLANA_TREASURY_ADDRESS;
  if (!treasuryAddr) throw new HttpError(503, 'NOT_CONFIGURED', 'SOLANA_TREASURY_ADDRESS is not configured');
  const userPubkey = new PublicKey(params.payerWallet);
  if (userPubkey.equals(deskKp.publicKey)) throw new HttpError(400, 'INVALID_REQUEST', 'Wallet cannot be the swap desk');
  return assemblePayWithSolTx({
    paymentId: params.paymentId,
    userPubkey,
    deskKp,
    conn,
    treasuryAddr,
    solAmountLamports: params.solAmountLamports,
    usdcAmountBase: params.usdcAmountBase,
  });
}

// ---------------------------------------------------------------------------
// Pay with an SPL token (devnet test tokens), priced by CoinGecko.
// ---------------------------------------------------------------------------

/** Price source for the desk: USD per whole token of a (devnet) mint. Injected in tests. */
export type UsdPriceFn = (mint: string) => Promise<number>;

/** CoinGecko first; if it fails, the last good price (≤10 min) or DexScreener (see backupPrice.ts). */
const coingeckoUsd: UsdPriceFn = async (mint) => {
  try {
    const p = await getInrPrice(mint);
    if (p.usdPerToken && p.usdPerToken > 0) {
      rememberUsdPrice(mint, p.usdPerToken);
      return p.usdPerToken;
    }
  } catch {
    // fall through to the backup
  }
  const backup = await backupUsdPrice(mint);
  if (!backup) throw new HttpError(502, 'MARKET_UNAVAILABLE', 'No USD price for this token');
  return backup.usd;
};

/**
 * Token base units the user owes for `usdcAmountBase` plus the 0.5% desk fee, at `usdPerToken`.
 * Rounded UP, so the desk is never short by a rounding step.
 */
/** SKR (the Seeker token) pays no desk fee: a Seeker perk. Keyed by mainnet mint. */
export const SKR_MAINNET_MINT = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3';
/** Desk fee in parts per thousand: 5 = 0.5%, 0 for SKR. */
export function deskFeePerMille(mint: string): bigint {
  return findTestToken(mint)?.mainnetMint === SKR_MAINNET_MINT ? 0n : 5n;
}

export function tokenAmountForUsdc(usdcAmountBase: bigint, usdPerToken: number, decimals: number, feePerMille = 5n): bigint {
  if (!(usdPerToken > 0) || !Number.isFinite(usdPerToken)) {
    throw new HttpError(502, 'MARKET_UNAVAILABLE', 'Invalid token price');
  }
  const totalUsdc = usdcAmountBase + (usdcAmountBase * feePerMille) / 1000n;
  const units = Math.ceil((Number(totalUsdc) / 1e6 / usdPerToken) * 10 ** decimals);
  if (!Number.isSafeInteger(units) || units <= 0) {
    throw new HttpError(400, 'INVALID_AMOUNT', 'Token amount out of range');
  }
  return BigInt(units);
}

export type BuildPayWithTokenTxParams = {
  paymentId: string;
  payerWallet: string;
  usdcAmountBase: bigint;
  /** Desk fee in parts per thousand; default deskFeePerMille(mint). */
  feePerMille?: bigint;
  mint: string;
  connectionOverride?: Connection;
  deskKeypairOverride?: Keypair;
  treasuryAddressOverride?: string;
  usdPriceFn?: UsdPriceFn;
};

/**
 * Prices an SPL-token payment and builds its atomic transaction:
 * user token -> desk, desk USDC -> treasury (exact), memo = payment ID. feePayer = user.
 */
export async function buildPayWithTokenTx(
  params: BuildPayWithTokenTxParams,
): Promise<{ tokenAmount: string; mint: string; txBase64: string }> {
  const token = findTestToken(params.mint);
  if (!token) throw new HttpError(400, 'UNSUPPORTED_TOKEN', 'This token cannot be used to pay');
  const deskKp = params.deskKeypairOverride ?? getDeskKeypair();
  const conn = params.connectionOverride ?? solanaConnection();
  const usdcAmountBase = params.usdcAmountBase;
  if (usdcAmountBase <= 0n) throw new HttpError(400, 'INVALID_AMOUNT', 'Amount must be greater than zero');
  if (usdcAmountBase + (usdcAmountBase * 5n) / 1000n > 5_000_000n) {
    throw new HttpError(400, 'SWAP_TOO_LARGE', 'Payment exceeds 5 USDC swap desk cap');
  }

  const deskUsdcAta = associatedTokenAddress(deskKp.publicKey, new PublicKey(DEVNET_USDC_MINT));
  try {
    const bal = await conn.getTokenAccountBalance(deskUsdcAta);
    const available = bal?.value?.amount ? BigInt(bal.value.amount) : 0n;
    if (available < usdcAmountBase) throw new HttpError(409, 'DESK_LIQUIDITY', 'Insufficient desk liquidity');
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(409, 'DESK_LIQUIDITY', 'Insufficient desk liquidity', err);
  }

  const usdPerToken = await (params.usdPriceFn ?? coingeckoUsd)(token.devnetMint);
  const tokenAmount = tokenAmountForUsdc(usdcAmountBase, usdPerToken, token.decimals, params.feePerMille ?? deskFeePerMille(token.devnetMint));
  const txBase64 = await rebuildPayWithTokenTx({
    paymentId: params.paymentId,
    payerWallet: params.payerWallet,
    mint: token.devnetMint,
    tokenAmount,
    usdcAmountBase,
    connectionOverride: conn,
    deskKeypairOverride: deskKp,
    treasuryAddressOverride: params.treasuryAddressOverride,
  });
  return { tokenAmount: tokenAmount.toString(), mint: token.devnetMint, txBase64 };
}

/** Builds (or rebuilds at signing time) the SPL-token payment tx at an already-locked token amount. */
export async function rebuildPayWithTokenTx(params: {
  paymentId: string;
  payerWallet: string;
  mint: string;
  tokenAmount: bigint;
  usdcAmountBase: bigint;
  connectionOverride?: Connection;
  deskKeypairOverride?: Keypair;
  treasuryAddressOverride?: string;
}): Promise<string> {
  const token = findTestToken(params.mint);
  if (!token) throw new HttpError(400, 'UNSUPPORTED_TOKEN', 'This token cannot be used to pay');
  const deskKp = params.deskKeypairOverride ?? getDeskKeypair();
  const conn = params.connectionOverride ?? solanaConnection();
  const treasuryAddr = params.treasuryAddressOverride ?? env.SOLANA_TREASURY_ADDRESS;
  if (!treasuryAddr) throw new HttpError(503, 'NOT_CONFIGURED', 'SOLANA_TREASURY_ADDRESS is not configured');

  let userPubkey: PublicKey;
  try {
    userPubkey = new PublicKey(params.payerWallet);
  } catch {
    throw new HttpError(400, 'INVALID_REQUEST', 'Invalid wallet address');
  }
  if (userPubkey.equals(deskKp.publicKey)) throw new HttpError(400, 'INVALID_REQUEST', 'Wallet cannot be the swap desk');

  const mintPk = new PublicKey(token.devnetMint);
  const usdcMintPk = new PublicKey(DEVNET_USDC_MINT);
  const treasuryPk = new PublicKey(treasuryAddr);
  const userTokenAta = associatedTokenAddress(userPubkey, mintPk);
  const deskTokenAta = associatedTokenAddress(deskKp.publicKey, mintPk);
  const deskUsdcAta = associatedTokenAddress(deskKp.publicKey, usdcMintPk);
  const treasuryUsdcAta = associatedTokenAddress(treasuryPk, usdcMintPk);

  const createAtaIdempotent = (ata: PublicKey, owner: PublicKey, mint: PublicKey) =>
    new TransactionInstruction({
      programId: ASSOCIATED_TOKEN_PROGRAM_ID,
      keys: [
        { pubkey: userPubkey, isSigner: true, isWritable: true },
        { pubkey: ata, isSigner: false, isWritable: true },
        { pubkey: owner, isSigner: false, isWritable: false },
        { pubkey: mint, isSigner: false, isWritable: false },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
        { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      ],
      data: Buffer.from([1]), // CreateIdempotent
    });

  const tx = new Transaction();
  tx.feePayer = userPubkey;
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed');
  tx.recentBlockhash = blockhash;
  tx.lastValidBlockHeight = lastValidBlockHeight;

  // Leg 1: user token -> desk (desk's token account created if needed; user pays its rent)
  tx.add(createAtaIdempotent(deskTokenAta, deskKp.publicKey, mintPk));
  tx.add(
    new TransactionInstruction({
      programId: TOKEN_PROGRAM_ID,
      keys: [
        { pubkey: userTokenAta, isSigner: false, isWritable: true },
        { pubkey: mintPk, isSigner: false, isWritable: false },
        { pubkey: deskTokenAta, isSigner: false, isWritable: true },
        { pubkey: userPubkey, isSigner: true, isWritable: false },
      ],
      data: Buffer.from([12, ...u64le(params.tokenAmount), token.decimals]), // TransferChecked
    }),
  );

  // Leg 2: desk USDC -> treasury, exact usdcAmount
  tx.add(createAtaIdempotent(treasuryUsdcAta, treasuryPk, usdcMintPk));
  tx.add(
    new TransactionInstruction({
      programId: TOKEN_PROGRAM_ID,
      keys: [
        { pubkey: deskUsdcAta, isSigner: false, isWritable: true },
        { pubkey: usdcMintPk, isSigner: false, isWritable: false },
        { pubkey: treasuryUsdcAta, isSigner: false, isWritable: true },
        { pubkey: deskKp.publicKey, isSigner: true, isWritable: false },
      ],
      data: Buffer.from([12, ...u64le(params.usdcAmountBase), 6]), // TransferChecked
    }),
  );

  // Leg 3: memo = payment ID
  tx.add(
    new TransactionInstruction({
      programId: MEMO_PROGRAM_ID,
      keys: [{ pubkey: userPubkey, isSigner: true, isWritable: false }],
      data: Buffer.from(params.paymentId, 'utf8'),
    }),
  );

  tx.partialSign(deskKp);
  return tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64');
}
