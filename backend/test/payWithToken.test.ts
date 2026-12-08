import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Keypair, PublicKey, Transaction } from '@solana/web3.js';
import { buildPayWithTokenTx, deskFeePerMille, tokenAmountForUsdc, TOKEN_PROGRAM_ID, MEMO_PROGRAM_ID } from '../src/services/swap/desk.ts';
import { TEST_TOKENS } from '../src/services/market/testTokens.ts';
import { toMainnetMint } from '../src/services/swap/jupiter.ts';
import type { ParsedTransaction } from '../src/services/solana/rpc.ts';
import { verifyUsdcTransfer, type ExpectedTransfer } from '../src/services/solana/verify.ts';

const BONK = TEST_TOKENS.find((t) => t.symbol === 'BONK')!;

describe('tokenAmountForUsdc', () => {
  it('adds the 0.5% fee and rounds up at the token decimals', () => {
    // 1 USDC + 0.005 fee = 1.005 USD; at $0.20 per token that is 5.025 tokens = 5,025,000 base units
    assert.equal(tokenAmountForUsdc(1_000_000n, 0.2, 6), 5_025_000n);
    // never rounds down: 1.005 / 0.3 = 3.35 tokens; any fractional base unit rounds up
    assert.equal(tokenAmountForUsdc(1_000_000n, 0.3, 6), 3_350_000n);
    assert.ok(tokenAmountForUsdc(1_000_001n, 0.3, 6) >= 3_350_004n);
  });

  it('handles a tiny-price token (BONK-like) without losing precision', () => {
    // 0.56 USDC at $0.00000193 → about 291,606 tokens → about 2.9e11 base units, inside the safe-integer range
    const units = tokenAmountForUsdc(560_000n, 0.00000193, 6);
    assert.ok(units > 291_000_000_000n && units < 292_000_000_000n);
  });

  it('charges no desk fee for SKR (Seeker perk), 0.5% for other tokens', () => {
    const skr = TEST_TOKENS.find((t) => t.symbol === 'SKR')!;
    assert.equal(deskFeePerMille(skr.devnetMint), 0n);
    assert.equal(deskFeePerMille(BONK.devnetMint), 5n);
    // 1 USDC at $0.20: 5 tokens with no fee, 5.025 with the 0.5% fee
    assert.equal(tokenAmountForUsdc(1_000_000n, 0.2, 6, deskFeePerMille(skr.devnetMint)), 5_000_000n);
  });

  it('rejects a missing or zero price', () => {
    assert.throws(() => tokenAmountForUsdc(1_000_000n, 0, 6));
    assert.throws(() => tokenAmountForUsdc(1_000_000n, Number.NaN, 6));
  });
});

describe('test tokens', () => {
  it('maps each devnet mint to its mainnet mint for pricing', () => {
    for (const t of TEST_TOKENS) assert.equal(toMainnetMint(t.devnetMint), t.mainnetMint);
  });
});

describe('buildPayWithTokenTx', () => {
  const desk = Keypair.generate();
  const user = Keypair.generate();
  const treasury = Keypair.generate().publicKey.toBase58();
  const conn = {
    getTokenAccountBalance: async () => ({ value: { amount: '50000000' } }),
    getLatestBlockhash: async () => ({ blockhash: '11111111111111111111111111111111', lastValidBlockHeight: 1 }),
  } as any;

  it('builds user token → desk, desk USDC → treasury, memo; desk-signed; user pays fees', async () => {
    const res = await buildPayWithTokenTx({
      paymentId: 'SP-ABCDEFGH',
      payerWallet: user.publicKey.toBase58(),
      usdcAmountBase: 1_000_000n,
      mint: BONK.devnetMint,
      connectionOverride: conn,
      deskKeypairOverride: desk,
      treasuryAddressOverride: treasury,
      usdPriceFn: async () => 0.2,
    });
    assert.equal(res.tokenAmount, '5025000');
    assert.equal(res.mint, BONK.devnetMint);

    const tx = Transaction.from(Buffer.from(res.txBase64, 'base64'));
    assert.ok(tx.feePayer?.equals(user.publicKey));
    const transfers = tx.instructions.filter((ix) => ix.programId.equals(TOKEN_PROGRAM_ID));
    assert.equal(transfers.length, 2);
    // Leg 1 moves the BONK mint, Leg 2 the USDC mint
    assert.ok(transfers[0]!.keys[1]!.pubkey.equals(new PublicKey(BONK.devnetMint)));
    assert.equal(tx.instructions.at(-1)!.programId.toBase58(), MEMO_PROGRAM_ID.toBase58());
    assert.equal(tx.instructions.at(-1)!.data.toString('utf8'), 'SP-ABCDEFGH');
    const deskSig = tx.signatures.find((s) => s.publicKey.equals(desk.publicKey));
    assert.ok(deskSig?.signature, 'desk partially signed');
  });

  it('rejects a token that is not on the test-token list', async () => {
    await assert.rejects(
      buildPayWithTokenTx({
        paymentId: 'SP-ABCDEFGH',
        payerWallet: user.publicKey.toBase58(),
        usdcAmountBase: 1_000_000n,
        mint: Keypair.generate().publicKey.toBase58(),
        connectionOverride: conn,
        deskKeypairOverride: desk,
        treasuryAddressOverride: treasury,
        usdPriceFn: async () => 1,
      }),
      /cannot be used to pay/,
    );
  });
});

describe('verifyUsdcTransfer (desk-funded SPL token)', () => {
  const USDC = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU';
  const PAYER = 'Sender1111111111111111111111111111111111111';
  const DESK = 'Desk111111111111111111111111111111111111111';
  const TREASURY = 'Treasury11111111111111111111111111111111111';
  const SIG = '5'.repeat(88);
  const TOKEN_REQUIRED = 5_025_000n;

  const expected: ExpectedTransfer = {
    signature: SIG,
    mint: USDC,
    decimals: 6,
    amount: 1_000_000n,
    sender: PAYER,
    recipient: TREASURY,
    memo: 'SP-ABCDEFGH',
    deskFunded: { deskAddress: DESK, solAmount: 0n, token: { mint: BONK.devnetMint, amount: TOKEN_REQUIRED } },
  };

  function tokenTx(o: { tokenMint?: string; tokenSent?: bigint } = {}): ParsedTransaction {
    const { tokenMint = BONK.devnetMint, tokenSent = TOKEN_REQUIRED } = o;
    const bal = (accountIndex: number, mint: string, owner: string, amt: bigint) => ({
      accountIndex,
      mint,
      owner,
      uiTokenAmount: { amount: amt.toString(), decimals: 6 },
    });
    return {
      slot: 1,
      blockTime: 1,
      meta: {
        err: null,
        preBalances: [1_000_000_000, 0, 0, 0, 0],
        postBalances: [999_990_000, 0, 0, 0, 0],
        preTokenBalances: [bal(1, tokenMint, PAYER, 10_000_000n), bal(2, tokenMint, DESK, 0n), bal(3, USDC, DESK, 50_000_000n), bal(4, USDC, TREASURY, 0n)],
        postTokenBalances: [
          bal(1, tokenMint, PAYER, 10_000_000n - tokenSent),
          bal(2, tokenMint, DESK, tokenSent),
          bal(3, USDC, DESK, 49_000_000n),
          bal(4, USDC, TREASURY, 1_000_000n),
        ],
      },
      transaction: {
        signatures: [SIG],
        message: {
          accountKeys: [
            { pubkey: PAYER, signer: true, writable: true },
            { pubkey: DESK, signer: true, writable: false },
            { pubkey: TREASURY, signer: false, writable: false },
          ],
          instructions: [{ programId: 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr', program: 'spl-memo', parsed: 'SP-ABCDEFGH' }],
        },
      },
    } as unknown as ParsedTransaction;
  }

  const code = (r: ReturnType<typeof verifyUsdcTransfer>) => (r.ok ? 'OK' : r.code);

  it('accepts a correct token payment', () => {
    assert.equal(code(verifyUsdcTransfer(tokenTx(), expected)), 'OK');
  });

  it('rejects a short token amount', () => {
    assert.equal(code(verifyUsdcTransfer(tokenTx({ tokenSent: TOKEN_REQUIRED - 1n }), expected)), 'SHORT_TOKEN');
  });

  it('rejects a payment made with a different mint', () => {
    const other = Keypair.generate().publicKey.toBase58();
    assert.equal(code(verifyUsdcTransfer(tokenTx({ tokenMint: other }), expected)), 'SHORT_TOKEN');
  });
});
