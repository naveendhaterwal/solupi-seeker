import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ParsedTransaction } from '../src/services/solana/rpc.ts';
import { MEMO_PROGRAM_ID, verifyUsdcTransfer, type ExpectedTransfer } from '../src/services/solana/verify.ts';

const USDC = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU';
const OTHER_MINT = 'So11111111111111111111111111111111111111112';
const SENDER = 'Sender1111111111111111111111111111111111111';
const TREASURY = 'Treasury11111111111111111111111111111111111';
const ATTACKER = 'Attacker11111111111111111111111111111111111';
const SIG = '5'.repeat(88);

const expected: ExpectedTransfer = { signature: SIG, mint: USDC, decimals: 6, amount: 11_180_000n, sender: SENDER, recipient: TREASURY, memo: 'SP-ABCDEFGH' };

type Opts = { err?: unknown; mint?: string; decimals?: number; amount?: bigint; from?: string; to?: string; signer?: string; memo?: string | null; sig?: string };

/** A jsonParsed getTransaction result for "from pays `amount` of `mint` to `to`". */
function tx(o: Opts = {}): ParsedTransaction {
  const { mint = USDC, decimals = 6, amount = 11_180_000n, from = SENDER, to = TREASURY, signer = from, memo = 'SP-ABCDEFGH' } = o;
  const bal = (accountIndex: number, owner: string, amt: bigint) => ({ accountIndex, mint, owner, uiTokenAmount: { amount: amt.toString(), decimals } });
  return {
    slot: 1,
    blockTime: 1,
    meta: {
      err: o.err ?? null,
      preTokenBalances: [bal(1, from, 50_000_000n), bal(2, to, 0n)],
      postTokenBalances: [bal(1, from, 50_000_000n - amount), bal(2, to, amount)],
    },
    transaction: {
      signatures: [o.sig ?? SIG],
      message: {
        accountKeys: [
          { pubkey: signer, signer: true, writable: true },
          { pubkey: 'srcAta', signer: false, writable: true },
          { pubkey: 'dstAta', signer: false, writable: true },
          ...(signer === from ? [] : [{ pubkey: from, signer: false, writable: false }]),
        ],
        instructions: [
          { programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', program: 'spl-token', parsed: { type: 'transferChecked' } },
          ...(memo === null ? [] : [{ programId: MEMO_PROGRAM_ID, program: 'spl-memo', parsed: memo }]),
        ],
      },
    },
  };
}

const code = (r: ReturnType<typeof verifyUsdcTransfer>) => (r.ok ? 'OK' : r.code);

describe('verifyUsdcTransfer', () => {
  it('accepts the exact payment', () => assert.equal(code(verifyUsdcTransfer(tx(), expected)), 'OK'));

  it('rejects a failed transaction', () => assert.equal(code(verifyUsdcTransfer(tx({ err: { InstructionError: [0, 'Custom'] } }), expected)), 'TX_FAILED'));
  it('rejects a different token', () => assert.equal(code(verifyUsdcTransfer(tx({ mint: OTHER_MINT }), expected)), 'WRONG_MINT'));
  it('rejects wrong decimals', () => assert.equal(code(verifyUsdcTransfer(tx({ decimals: 9 }), expected)), 'WRONG_DECIMALS'));
  it('rejects too little', () => assert.equal(code(verifyUsdcTransfer(tx({ amount: 11_170_000n }), expected)), 'WRONG_AMOUNT'));
  it('rejects too much', () => assert.equal(code(verifyUsdcTransfer(tx({ amount: 11_180_001n }), expected)), 'WRONG_AMOUNT'));
  it('rejects a different recipient', () => assert.equal(code(verifyUsdcTransfer(tx({ to: ATTACKER }), expected)), 'WRONG_RECIPIENT'));
  it('rejects a different sender', () => assert.equal(code(verifyUsdcTransfer(tx({ from: ATTACKER }), expected)), 'WRONG_SENDER'));
  it('rejects when the sender did not sign', () => assert.equal(code(verifyUsdcTransfer(tx({ signer: ATTACKER }), expected)), 'SENDER_NOT_SIGNER'));
  it('rejects a missing memo (replay of an unrelated transfer)', () => assert.equal(code(verifyUsdcTransfer(tx({ memo: null }), expected)), 'MISSING_MEMO'));
  it("rejects another payment's memo", () => assert.equal(code(verifyUsdcTransfer(tx({ memo: 'SP-ZZZZZZZZ' }), expected)), 'MISSING_MEMO'));
  it('rejects a signature mismatch', () => assert.equal(code(verifyUsdcTransfer(tx({ sig: '4'.repeat(88) }), expected)), 'WRONG_SIGNATURE'));
});

describe('verifyUsdcTransfer (deskFunded mode)', () => {
  const DESK = 'Desk111111111111111111111111111111111111111';
  const SOL_REQUIRED = 26_263_288n;

  const expectedDeskFunded: ExpectedTransfer = {
    signature: SIG,
    mint: USDC,
    decimals: 6,
    amount: 11_180_000n,
    sender: SENDER,
    recipient: TREASURY,
    memo: 'SP-ABCDEFGH',
    deskFunded: {
      deskAddress: DESK,
      solAmount: SOL_REQUIRED,
    },
  };

  type DeskOpts = {
    err?: unknown;
    desk?: string;
    treasury?: string;
    payer?: string;
    payerSigner?: boolean;
    deskSigner?: boolean;
    memo?: string | null;
    sig?: string;
    usdcAmount?: bigint;
    lamportsLost?: bigint;
  };

  function deskFundedTx(o: DeskOpts = {}): ParsedTransaction {
    const {
      desk = DESK,
      treasury = TREASURY,
      payer = SENDER,
      payerSigner = true,
      deskSigner = true,
      memo = 'SP-ABCDEFGH',
      sig = SIG,
      usdcAmount = 11_180_000n,
      lamportsLost = SOL_REQUIRED + 10_000n,
    } = o;

    const bal = (accountIndex: number, owner: string, amt: bigint) => ({
      accountIndex,
      mint: USDC,
      owner,
      uiTokenAmount: { amount: amt.toString(), decimals: 6 },
    });

    const payerPreLamports = 100_000_000;
    const payerPostLamports = payerPreLamports - Number(lamportsLost);

    return {
      slot: 1,
      blockTime: 1,
      meta: {
        err: o.err ?? null,
        preBalances: [payerPreLamports, 50_000_000, 0],
        postBalances: [payerPostLamports, 50_000_000 + Number(lamportsLost), 0],
        preTokenBalances: [bal(1, desk, 50_000_000n), bal(2, treasury, 0n)],
        postTokenBalances: [bal(1, desk, 50_000_000n - usdcAmount), bal(2, treasury, usdcAmount)],
      },
      transaction: {
        signatures: [sig],
        message: {
          accountKeys: [
            { pubkey: payer, signer: payerSigner, writable: true },
            { pubkey: desk, signer: deskSigner, writable: true },
            { pubkey: treasury, signer: false, writable: false },
          ],
          instructions: [
            { programId: 'SystemProgram', parsed: { type: 'transfer' } },
            { programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', program: 'spl-token', parsed: { type: 'transferChecked' } },
            ...(memo === null ? [] : [{ programId: MEMO_PROGRAM_ID, program: 'spl-memo', parsed: memo }]),
          ],
        },
      },
    };
  }

  it('accepts valid deskFunded transfer (pass)', () => {
    assert.equal(code(verifyUsdcTransfer(deskFundedTx(), expectedDeskFunded)), 'OK');
  });

  it('rejects deskFunded transfer with wrong payer', () => {
    assert.equal(code(verifyUsdcTransfer(deskFundedTx({ payerSigner: false }), expectedDeskFunded)), 'SENDER_NOT_SIGNER');
    assert.equal(code(verifyUsdcTransfer(deskFundedTx({ payer: ATTACKER }), expectedDeskFunded)), 'SENDER_NOT_SIGNER');
  });

  it('rejects deskFunded transfer with missing memo', () => {
    assert.equal(code(verifyUsdcTransfer(deskFundedTx({ memo: null }), expectedDeskFunded)), 'MISSING_MEMO');
  });

  it('rejects deskFunded transfer with short SOL', () => {
    assert.equal(code(verifyUsdcTransfer(deskFundedTx({ lamportsLost: SOL_REQUIRED - 1000n }), expectedDeskFunded)), 'SHORT_SOL');
  });

  it('still accepts a desk-funded payment after a restart (quote no longer in memory, solAmount 0n)', () => {
    const afterRestart = { ...expectedDeskFunded, deskFunded: { deskAddress: DESK, solAmount: 0n } };
    assert.equal(code(verifyUsdcTransfer(deskFundedTx({ lamportsLost: 1n }), afterRestart)), 'OK');
  });

  it('rejects USDC from an address that is neither the payer nor the desk', () => {
    assert.equal(code(verifyUsdcTransfer(deskFundedTx({ desk: ATTACKER }), expectedDeskFunded)), 'WRONG_SENDER');
  });

  it('keeps direct USDC payments working when a desk exists', () => {
    assert.equal(code(verifyUsdcTransfer(tx(), { ...expected, deskFunded: { deskAddress: DESK, solAmount: 0n } })), 'OK');
  });
});
