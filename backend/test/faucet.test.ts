import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Keypair, LAMPORTS_PER_SOL, SystemProgram, type Connection, type Transaction } from '@solana/web3.js';
import { env } from '../src/config/env.js';
import { FAUCET_COOLDOWN_MS, FAUCET_MAX, getFaucetInfo, resetFaucetState, sendAirdrop } from '../src/services/faucet/faucet.js';
import { HttpError } from '../src/utils/errors.js';

/** A fake devnet connection: fixed funder balances, records what was sent. */
function fakeConnection(opts: { sol: number; usdc: number; fail?: boolean }) {
  const sent: Transaction[] = [];
  const conn = {
    getBalance: async () => Math.round(opts.sol * LAMPORTS_PER_SOL),
    getParsedTokenAccountsByOwner: async () => ({
      value: [{ account: { data: { parsed: { info: { tokenAmount: { uiAmount: opts.usdc } } } } } }],
    }),
    sendTransaction: async (tx: Transaction) => {
      if (opts.fail) throw new Error('rpc down');
      sent.push(tx);
      return 'SIG';
    },
    confirmTransaction: async () => ({ value: { err: null } }),
  } as unknown as Connection;
  return { conn, sent };
}

const funder = Keypair.generate();
const user = Keypair.generate().publicKey.toBase58();

async function rejects(p: Promise<unknown>, code: string) {
  await assert.rejects(p, (err: unknown) => err instanceof HttpError && err.code === code);
}

describe('devnet faucet', () => {
  beforeEach(() => resetFaucetState());

  it('caps one request at the per-request limit, or less when the funder is low', async () => {
    const rich = await getFaucetInfo(fakeConnection({ sol: 3, usdc: 40 }).conn, funder);
    assert.deepEqual(rich.max, { sol: FAUCET_MAX.sol, usdc: FAUCET_MAX.usdc });
    const poor = await getFaucetInfo(fakeConnection({ sol: 0.25, usdc: 1.5 }).conn, funder);
    assert.deepEqual(poor.max, { sol: 0.2, usdc: 1.5 }); // 0.05 SOL stays with the funder for fees
  });

  it('sends SOL and USDC in one transaction', async () => {
    const { conn, sent } = fakeConnection({ sol: 3, usdc: 40 });
    const r = await sendAirdrop({ wallet: user, sol: 0.1, usdc: 2, connectionOverride: conn, funderOverride: funder });
    assert.deepEqual(r, { signature: 'SIG', sol: 0.1, usdc: 2, tokens: [] });
    assert.equal(sent.length, 1);
    const ixs = sent[0]!.instructions;
    assert.ok(ixs[0]!.programId.equals(SystemProgram.programId));
    assert.equal(ixs.length, 3); // SOL transfer + create USDC account (idempotent) + USDC transfer
  });

  it('mints each devnet test token when asked, in the same transaction', async () => {
    const { conn, sent } = fakeConnection({ sol: 3, usdc: 40 });
    const r = await sendAirdrop({ wallet: user, sol: 0.1, usdc: 0, tokens: true, connectionOverride: conn, funderOverride: funder });
    assert.deepEqual(r.tokens.map((t) => t.symbol), ['BONK', 'JUP', 'SKR']);
    assert.equal(sent[0]!.instructions.length, 1 + 3 * 2); // SOL + (create account + mint) per token
  });

  it('rejects nothing, over-limit and negative amounts', async () => {
    const { conn } = fakeConnection({ sol: 3, usdc: 40 });
    const base = { wallet: user, connectionOverride: conn, funderOverride: funder };
    await rejects(sendAirdrop({ ...base, sol: 0, usdc: 0 }), 'INVALID_AMOUNT');
    await rejects(sendAirdrop({ ...base, sol: -1, usdc: 1 }), 'INVALID_AMOUNT');
    await rejects(sendAirdrop({ ...base, sol: FAUCET_MAX.sol + 0.1, usdc: 0 }), 'OVER_LIMIT');
    await rejects(sendAirdrop({ ...base, sol: 0, usdc: FAUCET_MAX.usdc + 1 }), 'OVER_LIMIT');
  });

  it('refuses more than the funder holds', async () => {
    const { conn } = fakeConnection({ sol: 3, usdc: 1 });
    await rejects(sendAirdrop({ wallet: user, sol: 0, usdc: 2, connectionOverride: conn, funderOverride: funder }), 'FAUCET_LOW');
  });

  it('refuses our own wallets', async () => {
    const { conn } = fakeConnection({ sol: 3, usdc: 40 });
    await rejects(sendAirdrop({ wallet: funder.publicKey.toBase58(), sol: 0.1, usdc: 0, connectionOverride: conn, funderOverride: funder }), 'INVALID_REQUEST');
    if (env.SOLANA_TREASURY_ADDRESS) {
      await rejects(sendAirdrop({ wallet: env.SOLANA_TREASURY_ADDRESS, sol: 0.1, usdc: 0, connectionOverride: conn, funderOverride: funder }), 'INVALID_REQUEST');
    }
  });

  it('makes a wallet wait between airdrops, but not after a failed one', async () => {
    const ok = fakeConnection({ sol: 3, usdc: 40 });
    const base = { wallet: user, sol: 0.1, usdc: 0, funderOverride: funder };
    await sendAirdrop({ ...base, connectionOverride: ok.conn, now: 1_000 });
    await rejects(sendAirdrop({ ...base, connectionOverride: ok.conn, now: 1_000 + FAUCET_COOLDOWN_MS - 1 }), 'COOLDOWN');
    await sendAirdrop({ ...base, connectionOverride: ok.conn, now: 1_000 + FAUCET_COOLDOWN_MS });

    resetFaucetState();
    const down = fakeConnection({ sol: 3, usdc: 40, fail: true });
    await rejects(sendAirdrop({ ...base, connectionOverride: down.conn, now: 5_000 }), 'AIRDROP_FAILED');
    await sendAirdrop({ ...base, connectionOverride: ok.conn, now: 5_001 }); // the failed try didn't start a cooldown
  });
});
