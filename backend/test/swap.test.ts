import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Keypair, PublicKey, SystemInstruction, Transaction } from '@solana/web3.js';
import {
  buildSwapTx,
  buildPayWithSolTx,
  rebuildPayWithSolTx,
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  MEMO_PROGRAM_ID,
  isDeskEnabled,
} from '../src/services/swap/desk.js';
import {
  JupiterQuoteResponseSchema,
  JupiterPriceResponseSchema,
  toMainnetMint,
  MAINNET_USDC_MINT,
  DEVNET_USDC_MINT,
  SOL_MINT,
} from '../src/services/swap/jupiter.js';
import { HttpError } from '../src/utils/errors.js';

describe('swap desk & jupiter unit tests', () => {
  const dummyDeskKeypair = Keypair.generate();
  const dummyUserKeypair = Keypair.generate();
  const userAddress = dummyUserKeypair.publicKey.toBase58();

  // Mock RPC connection that doesn't hit the network
  const mockConnection = {
    getLatestBlockhash: async () => ({
      blockhash: 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG',
      lastValidBlockHeight: 123456,
    }),
    getBalance: async () => 10_000_000_000, // 10 SOL
    getTokenAccountBalance: async () => ({
      value: { amount: '10000000', decimals: 6, uiAmount: 10 }, // 10 USDC
    }),
    getFeeForMessage: async () => ({ value: 10000 }),
    getAccountInfo: async () => null,
    getMinimumBalanceForRentExemption: async () => 2039280,
  } as any;

  describe('jupiter zod schemas & samples', () => {
    it('parses real Jupiter price API sample', () => {
      const sample = {
        [MAINNET_USDC_MINT]: {
          createdAt: '2024-06-05T08:55:25.527Z',
          liquidity: 396889098.08,
          usdPrice: 0.9997706,
          blockId: 463352691,
          decimals: 6,
          priceChange24h: 0.02249,
        },
        [SOL_MINT]: {
          createdAt: '2024-06-05T08:55:25.527Z',
          liquidity: 903935153.49,
          usdPrice: 95.16937,
          blockId: 463352692,
          decimals: 9,
          priceChange24h: -6.7233,
        },
      };

      const parsed = JupiterPriceResponseSchema.safeParse(sample);
      assert.equal(parsed.success, true);
      if (parsed.success) {
        assert.equal(parsed.data[MAINNET_USDC_MINT]?.usdPrice, 0.9997706);
        assert.equal(parsed.data[SOL_MINT]?.priceChange24h, -6.7233);
      }
    });

    it('parses real Jupiter quote ExactIn sample', () => {
      const sample = {
        inputMint: SOL_MINT,
        inAmount: '10000000',
        outputMint: MAINNET_USDC_MINT,
        outAmount: '951930',
        otherAmountThreshold: '947171',
        swapMode: 'ExactIn',
        slippageBps: 50,
        platformFee: null,
        priceImpactPct: '0',
      };

      const parsed = JupiterQuoteResponseSchema.safeParse(sample);
      assert.equal(parsed.success, true);
      if (parsed.success) {
        assert.equal(parsed.data.inAmount, '10000000');
        assert.equal(parsed.data.outAmount, '951930');
        assert.equal(parsed.data.priceImpactPct, 0);
      }
    });

    it('maps devnet USDC to mainnet USDC for Jupiter', () => {
      assert.equal(toMainnetMint(DEVNET_USDC_MINT), MAINNET_USDC_MINT);
      assert.equal(toMainnetMint('USDC'), MAINNET_USDC_MINT);
      assert.equal(toMainnetMint(SOL_MINT), SOL_MINT);
      assert.equal(toMainnetMint('SOL'), SOL_MINT);
    });
  });

  describe('desk.buildSwapTx fee math and flooring', () => {
    it('applies 0.5% fee floored on SOL -> USDC swap', async () => {
      // 0.01 SOL (10,000,000 lamports) -> quote gives 951,930 USDC base units
      // fee = floor(951930 * 0.005) = 4759
      // outAmount = 951930 - 4759 = 947171
      const mockQuoteFn = async () => ({
        inputMint: SOL_MINT,
        inAmount: '10000000',
        outputMint: MAINNET_USDC_MINT,
        outAmount: '951930',
        priceImpactPct: 0,
      });

      const res = await buildSwapTx({
        wallet: userAddress,
        inMint: SOL_MINT,
        outMint: DEVNET_USDC_MINT,
        inAmount: '10000000',
        deskKeypairOverride: dummyDeskKeypair,
        connectionOverride: mockConnection,
        getQuoteFn: mockQuoteFn,
      });

      assert.equal(res.inAmount, '10000000');
      assert.equal(res.feeAmount, '4759');
      assert.equal(res.outAmount, '947171');
      assert.equal(res.priceImpactPct, 0);
      assert.ok(res.txBase64.length > 0);
      assert.ok(res.expiresAt > Date.now());
    });

    it('applies 0.5% fee floored on USDC -> SOL swap', async () => {
      // 1 USDC (1,000,000 base units) -> quote gives 10,500,000 lamports
      // fee = floor(10,500,000 * 0.005) = 52500
      // outAmount = 10,500,000 - 52500 = 10,447,500 lamports
      const mockQuoteFn = async () => ({
        inputMint: MAINNET_USDC_MINT,
        inAmount: '1000000',
        outputMint: SOL_MINT,
        outAmount: '10500000',
        priceImpactPct: 0.02,
      });

      const res = await buildSwapTx({
        wallet: userAddress,
        inMint: DEVNET_USDC_MINT,
        outMint: SOL_MINT,
        inAmount: '1000000',
        deskKeypairOverride: dummyDeskKeypair,
        connectionOverride: mockConnection,
        getQuoteFn: mockQuoteFn,
      });

      assert.equal(res.inAmount, '1000000');
      assert.equal(res.feeAmount, '52500');
      assert.equal(res.outAmount, '10447500');
      assert.equal(res.priceImpactPct, 0.02);
    });
  });

  describe('desk.buildSwapTx 5 USDC cap enforcement', () => {
    it('rejects USDC input > 5 USDC with 400 SWAP_TOO_LARGE', async () => {
      const mockQuoteFn = async () => ({
        inputMint: MAINNET_USDC_MINT,
        inAmount: '5000001',
        outputMint: SOL_MINT,
        outAmount: '52500000',
      });

      await assert.rejects(
        async () => {
          await buildSwapTx({
            wallet: userAddress,
            inMint: DEVNET_USDC_MINT,
            outMint: SOL_MINT,
            inAmount: '5000001', // > 5 USDC
            deskKeypairOverride: dummyDeskKeypair,
            connectionOverride: mockConnection,
            getQuoteFn: mockQuoteFn,
          });
        },
        (err: any) => err instanceof HttpError && err.status === 400 && err.code === 'SWAP_TOO_LARGE',
      );
    });

    it('rejects SOL input worth > 5 USDC with 400 SWAP_TOO_LARGE', async () => {
      // 0.1 SOL -> quote gives 9,519,300 USDC base units (> 5 USDC)
      const mockQuoteFn = async () => ({
        inputMint: SOL_MINT,
        inAmount: '100000000',
        outputMint: MAINNET_USDC_MINT,
        outAmount: '9519300',
      });

      await assert.rejects(
        async () => {
          await buildSwapTx({
            wallet: userAddress,
            inMint: SOL_MINT,
            outMint: DEVNET_USDC_MINT,
            inAmount: '100000000',
            deskKeypairOverride: dummyDeskKeypair,
            connectionOverride: mockConnection,
            getQuoteFn: mockQuoteFn,
          });
        },
        (err: any) => err instanceof HttpError && err.status === 400 && err.code === 'SWAP_TOO_LARGE',
      );
    });

    it('rejects the desk itself as the user wallet (it would sign every leg)', async () => {
      const mockQuoteFn = async () => ({
        inputMint: SOL_MINT,
        inAmount: '10000000',
        outputMint: MAINNET_USDC_MINT,
        outAmount: '951930',
      });

      await assert.rejects(
        async () => {
          await buildSwapTx({
            wallet: dummyDeskKeypair.publicKey.toBase58(),
            inMint: SOL_MINT,
            outMint: DEVNET_USDC_MINT,
            inAmount: '10000000',
            deskKeypairOverride: dummyDeskKeypair,
            connectionOverride: mockConnection,
            getQuoteFn: mockQuoteFn,
          });
        },
        (err: any) => err instanceof HttpError && err.status === 400 && err.code === 'INVALID_REQUEST',
      );
    });
  });

  describe('desk.buildSwapTx liquidity enforcement', () => {
    it('rejects with 409 DESK_LIQUIDITY when desk has insufficient USDC balance', async () => {
      const lowUsdcConnection = {
        getLatestBlockhash: async () => ({
          blockhash: 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG',
          lastValidBlockHeight: 123456,
        }),
        getBalance: async () => 10_000_000_000,
        getTokenAccountBalance: async () => ({
          value: { amount: '100', decimals: 6, uiAmount: 0.0001 }, // only 100 base units
        }),
      } as any;

      const mockQuoteFn = async () => ({
        inputMint: SOL_MINT,
        inAmount: '10000000',
        outputMint: MAINNET_USDC_MINT,
        outAmount: '951930',
      });

      await assert.rejects(
        async () => {
          await buildSwapTx({
            wallet: userAddress,
            inMint: SOL_MINT,
            outMint: DEVNET_USDC_MINT,
            inAmount: '10000000',
            deskKeypairOverride: dummyDeskKeypair,
            connectionOverride: lowUsdcConnection,
            getQuoteFn: mockQuoteFn,
          });
        },
        (err: any) => err instanceof HttpError && err.status === 409 && err.code === 'DESK_LIQUIDITY',
      );
    });

    it('rejects with 409 DESK_LIQUIDITY when desk has insufficient SOL balance', async () => {
      const lowSolConnection = {
        getLatestBlockhash: async () => ({
          blockhash: 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG',
          lastValidBlockHeight: 123456,
        }),
        getBalance: async () => 1000, // only 1000 lamports
        getTokenAccountBalance: async () => ({
          value: { amount: '10000000', decimals: 6, uiAmount: 10 },
        }),
      } as any;

      const mockQuoteFn = async () => ({
        inputMint: MAINNET_USDC_MINT,
        inAmount: '1000000',
        outputMint: SOL_MINT,
        outAmount: '10500000',
      });

      await assert.rejects(
        async () => {
          await buildSwapTx({
            wallet: userAddress,
            inMint: DEVNET_USDC_MINT,
            outMint: SOL_MINT,
            inAmount: '1000000',
            deskKeypairOverride: dummyDeskKeypair,
            connectionOverride: lowSolConnection,
            getQuoteFn: mockQuoteFn,
          });
        },
        (err: any) => err instanceof HttpError && err.status === 409 && err.code === 'DESK_LIQUIDITY',
      );
    });
  });

  describe('desk.buildSwapTx legs, feePayer, and partial signatures', () => {
    it('builds transaction with correct feePayer, instructions, and partial signature (SOL -> USDC)', async () => {
      const { Transaction } = await import('@solana/web3.js');
      const mockQuoteFn = async () => ({
        inputMint: SOL_MINT,
        inAmount: '10000000',
        outputMint: MAINNET_USDC_MINT,
        outAmount: '951930',
      });

      const res = await buildSwapTx({
        wallet: userAddress,
        inMint: SOL_MINT,
        outMint: DEVNET_USDC_MINT,
        inAmount: '10000000',
        deskKeypairOverride: dummyDeskKeypair,
        connectionOverride: mockConnection,
        getQuoteFn: mockQuoteFn,
      });

      const tx = Transaction.from(Buffer.from(res.txBase64, 'base64'));

      // feePayer is the user
      assert.equal(tx.feePayer?.toBase58(), userAddress);

      // Verify instructions: leg 1 (SOL transfer), ATA CreateIdempotent, leg 2 (USDC transferChecked), Memo
      assert.equal(tx.instructions.length, 4);

      // Instruction 1: SystemProgram transfer
      assert.equal(tx.instructions[0]?.programId.toBase58(), '11111111111111111111111111111111');

      // Instruction 2: Associated Token Program (CreateIdempotent)
      assert.equal(tx.instructions[1]?.programId.toBase58(), ASSOCIATED_TOKEN_PROGRAM_ID.toBase58());

      // Instruction 3: SPL Token Program (TransferChecked)
      assert.equal(tx.instructions[2]?.programId.toBase58(), TOKEN_PROGRAM_ID.toBase58());

      // Instruction 4: Memo Program
      assert.equal(tx.instructions[3]?.programId.toBase58(), MEMO_PROGRAM_ID.toBase58());
      assert.ok(tx.instructions[3]?.data.toString('utf8').startsWith(`swap:${res.quoteId}`));

      // Verify signatures: Desk signature is present; user signature is null
      const deskSigEntry = tx.signatures.find(
        (s) => s.publicKey.toBase58() === dummyDeskKeypair.publicKey.toBase58(),
      );
      assert.ok(deskSigEntry);
      assert.ok(deskSigEntry.signature !== null);

      const userSigEntry = tx.signatures.find(
        (s) => s.publicKey.toBase58() === dummyUserKeypair.publicKey.toBase58(),
      );
      assert.ok(userSigEntry);
      assert.equal(userSigEntry.signature, null);
    });

    it('builds transaction with correct instructions (USDC -> SOL)', async () => {
      const { Transaction } = await import('@solana/web3.js');
      const mockQuoteFn = async () => ({
        inputMint: MAINNET_USDC_MINT,
        inAmount: '1000000',
        outputMint: SOL_MINT,
        outAmount: '10500000',
      });

      const res = await buildSwapTx({
        wallet: userAddress,
        inMint: DEVNET_USDC_MINT,
        outMint: SOL_MINT,
        inAmount: '1000000',
        deskKeypairOverride: dummyDeskKeypair,
        connectionOverride: mockConnection,
        getQuoteFn: mockQuoteFn,
      });

      const tx = Transaction.from(Buffer.from(res.txBase64, 'base64'));

      // feePayer is the user
      assert.equal(tx.feePayer?.toBase58(), userAddress);

      // Instructions: ATA create for desk, leg 1 (USDC TransferChecked), leg 2 (SOL transfer), Memo
      assert.equal(tx.instructions.length, 4);
      assert.equal(tx.instructions[0]?.programId.toBase58(), ASSOCIATED_TOKEN_PROGRAM_ID.toBase58());
      assert.equal(tx.instructions[1]?.programId.toBase58(), TOKEN_PROGRAM_ID.toBase58());
      assert.equal(tx.instructions[2]?.programId.toBase58(), '11111111111111111111111111111111');
      assert.equal(tx.instructions[3]?.programId.toBase58(), MEMO_PROGRAM_ID.toBase58());

      // Desk signature present, user signature absent
      const deskSigEntry = tx.signatures.find(
        (s) => s.publicKey.toBase58() === dummyDeskKeypair.publicKey.toBase58(),
      );
      assert.ok(deskSigEntry?.signature !== null);

      const userSigEntry = tx.signatures.find(
        (s) => s.publicKey.toBase58() === dummyUserKeypair.publicKey.toBase58(),
      );
      assert.equal(userSigEntry?.signature, null);
    });

    it('calculates networkFeeLamports and accountSetupLamports in quote', async () => {
      const mockQuoteFn = async () => ({
        inputMint: SOL_MINT,
        inAmount: '10000000',
        outputMint: MAINNET_USDC_MINT,
        outAmount: '951930',
      });

      const res = await buildSwapTx({
        wallet: userAddress,
        inMint: SOL_MINT,
        outMint: DEVNET_USDC_MINT,
        inAmount: '10000000',
        deskKeypairOverride: dummyDeskKeypair,
        connectionOverride: mockConnection,
        getQuoteFn: mockQuoteFn,
      });

      assert.equal(res.networkFeeLamports, 10000);
      assert.equal(res.accountSetupLamports, 2039280);
    });
  });

  describe('desk.buildPayWithSolTx (Phase 5 pay with SOL)', () => {
    const dummyTreasuryKeypair = Keypair.generate();
    const treasuryAddress = dummyTreasuryKeypair.publicKey.toBase58();

    it('builds atomic transaction with user SOL -> desk and desk USDC -> treasury', async () => {
      const { Transaction } = await import('@solana/web3.js');
      // Pay ₹240 = 2.54 USDC = 2,540,000 base units
      // fee = floor(2540000 * 0.005) = 12,700
      // total needed = 2,552,700
      let quotedSwapMode: string | undefined;
      let quotedAmount: string | undefined;
      const mockQuoteFn = async (inMint: string, outMint: string, amount: any, mode?: any) => {
        quotedSwapMode = mode;
        quotedAmount = amount.toString();
        return {
          inputMint: SOL_MINT,
          inAmount: '26800000', // ~0.0268 SOL
          outputMint: MAINNET_USDC_MINT,
          outAmount: amount.toString(),
        };
      };

      const res = await buildPayWithSolTx({
        paymentId: 'SP-TESTPAY5',
        payerWallet: userAddress,
        usdcAmountBase: 2_540_000n,
        connectionOverride: mockConnection,
        deskKeypairOverride: dummyDeskKeypair,
        treasuryAddressOverride: treasuryAddress,
        getQuoteFn: mockQuoteFn,
      });

      assert.equal(quotedSwapMode, 'ExactOut');
      assert.equal(quotedAmount, '2552700');
      assert.equal(res.solAmount, '26800000');

      const tx = Transaction.from(Buffer.from(res.txBase64, 'base64'));
      assert.equal(tx.feePayer?.toBase58(), userAddress);

      // Leg 1: SOL transfer to desk
      // Leg 2: CreateIdempotent ATA for treasury + USDC TransferChecked from desk to treasury
      // Leg 3: Memo with paymentId
      assert.equal(tx.instructions.length, 4);
      assert.equal(tx.instructions[0]?.programId.toBase58(), '11111111111111111111111111111111');
      assert.equal(tx.instructions[1]?.programId.toBase58(), ASSOCIATED_TOKEN_PROGRAM_ID.toBase58());
      assert.equal(tx.instructions[2]?.programId.toBase58(), TOKEN_PROGRAM_ID.toBase58());
      assert.equal(tx.instructions[3]?.programId.toBase58(), MEMO_PROGRAM_ID.toBase58());

      // Desk signed, user has not signed yet
      const deskSigEntry = tx.signatures.find(
        (s) => s.publicKey.toBase58() === dummyDeskKeypair.publicKey.toBase58(),
      );
      assert.ok(deskSigEntry?.signature !== null);

      const userSigEntry = tx.signatures.find(
        (s) => s.publicKey.toBase58() === dummyUserKeypair.publicKey.toBase58(),
      );
      assert.equal(userSigEntry?.signature, null);
    });

    it('rejects if desk USDC liquidity is insufficient', async () => {
      const lowBalanceConn = {
        ...mockConnection,
        getTokenAccountBalance: async () => ({
          value: { amount: '1000', decimals: 6, uiAmount: 0.001 },
        }),
      };

      await assert.rejects(
        async () => {
          await buildPayWithSolTx({
            paymentId: 'SP-LOWLIQUID',
            payerWallet: userAddress,
            usdcAmountBase: 2_540_000n,
            connectionOverride: lowBalanceConn,
            deskKeypairOverride: dummyDeskKeypair,
            treasuryAddressOverride: treasuryAddress,
          });
        },
        (err: any) => err instanceof HttpError && err.status === 409 && err.code === 'DESK_LIQUIDITY',
      );
    });

    it('rejects if total USDC needed exceeds 5 USDC cap', async () => {
      await assert.rejects(
        async () => {
          await buildPayWithSolTx({
            paymentId: 'SP-TOOBIGPAY',
            payerWallet: userAddress,
            usdcAmountBase: 5_500_000n, // > 5 USDC
            connectionOverride: mockConnection,
            deskKeypairOverride: dummyDeskKeypair,
            treasuryAddressOverride: treasuryAddress,
          });
        },
        (err: any) => err instanceof HttpError && err.status === 400 && err.code === 'SWAP_TOO_LARGE',
      );
    });
  });
});

describe('rebuildPayWithSolTx (pay-with-SOL is signed at Approve, not at Confirm)', () => {
  const desk = Keypair.generate();
  const payer = Keypair.generate();
  const treasury = Keypair.generate().publicKey.toBase58();
  const hashes = ['EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG', '4sGjMW1sUnHzSxGspuhpqLDx6wiyjNtZAMdL4VZHirAn'];
  let call = 0;
  const conn = {
    getLatestBlockhash: async () => ({ blockhash: hashes[call++ % 2], lastValidBlockHeight: 1 }),
  } as any;

  it('uses a fresh blockhash every call and keeps the locked SOL amount', async () => {
    const args = {
      paymentId: 'SP-ABCDEFGH',
      payerWallet: payer.publicKey.toBase58(),
      solAmountLamports: 5_741_471n,
      usdcAmountBase: 540_000n,
      connectionOverride: conn,
      deskKeypairOverride: desk,
      treasuryAddressOverride: treasury,
    };
    const a = Transaction.from(Buffer.from(await rebuildPayWithSolTx(args), 'base64'));
    const b = Transaction.from(Buffer.from(await rebuildPayWithSolTx(args), 'base64'));
    assert.notEqual(a.recentBlockhash, b.recentBlockhash);
    for (const tx of [a, b]) {
      const solLeg = SystemInstruction.decodeTransfer(tx.instructions[0]!);
      assert.equal(solLeg.lamports, 5_741_471n);
      assert.equal(tx.feePayer?.toBase58(), payer.publicKey.toBase58());
      const deskSig = tx.signatures.find((s) => s.publicKey.equals(desk.publicKey));
      const payerSig = tx.signatures.find((s) => s.publicKey.equals(payer.publicKey));
      assert.ok(deskSig?.signature, 'desk signed');
      assert.equal(payerSig?.signature, null, 'payer has not signed yet');
    }
  });
});
