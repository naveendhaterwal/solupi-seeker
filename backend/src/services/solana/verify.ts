import type { ParsedTransaction, TokenBalance } from './rpc.js';

export const MEMO_PROGRAM_ID = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
const MEMO_V1_PROGRAM_ID = 'Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo';

export type ExpectedTransfer = {
  signature: string;
  mint: string;
  decimals: number;
  amount: bigint; // base units
  sender: string; // owner wallet
  recipient: string; // treasury owner wallet
  memo: string; // payment ID
  deskFunded?: {
    deskAddress: string;
    solAmount: bigint; // minimum lamports payer must lose
    /** SPL payments: the payer must send at least `amount` of `mint` to the desk. */
    token?: { mint: string; amount: bigint };
  };
};

export type VerifyResult = { ok: true } | { ok: false; code: VerifyFailure; reason: string };
export type VerifyFailure =
  | 'TX_FAILED'
  | 'WRONG_SIGNATURE'
  | 'WRONG_MINT'
  | 'WRONG_DECIMALS'
  | 'WRONG_AMOUNT'
  | 'WRONG_RECIPIENT'
  | 'WRONG_SENDER'
  | 'SENDER_NOT_SIGNER'
  | 'SHORT_SOL'
  | 'SHORT_TOKEN'
  | 'MISSING_MEMO';

/** Net change in `mint` held by `owner`, across all their token accounts. */
function ownerDelta(tx: ParsedTransaction, owner: string, mint: string): { delta: bigint; decimals?: number } {
  const sum = (list: TokenBalance[] | undefined) =>
    (list ?? []).filter((b) => b.owner === owner && b.mint === mint).reduce((acc, b) => acc + BigInt(b.uiTokenAmount.amount), 0n);
  const decimals = [...(tx.meta?.postTokenBalances ?? []), ...(tx.meta?.preTokenBalances ?? [])].find((b) => b.mint === mint)?.uiTokenAmount
    .decimals;
  return { delta: sum(tx.meta?.postTokenBalances) - sum(tx.meta?.preTokenBalances), decimals };
}

function memos(tx: ParsedTransaction): string[] {
  return tx.transaction.message.instructions
    .filter((ix) => ix.programId === MEMO_PROGRAM_ID || ix.programId === MEMO_V1_PROGRAM_ID)
    .map((ix) => (typeof ix.parsed === 'string' ? ix.parsed : ''));
}

/**
 * Proves a confirmed transaction is *this* payment: it succeeded, moved exactly
 * `amount` of the USDC mint from the sender (who signed it) to the treasury,
 * and carries the payment ID as a memo so it can't be replayed for another payment.
 * Pure: no I/O, so every rule is unit-tested.
 */
export function verifyUsdcTransfer(
  tx: ParsedTransaction,
  exp: ExpectedTransfer,
  deskFundedOverride?: ExpectedTransfer['deskFunded'],
): VerifyResult {
  const fail = (code: VerifyFailure, reason: string): VerifyResult => ({ ok: false, code, reason });

  if (!tx.transaction.signatures.includes(exp.signature)) return fail('WRONG_SIGNATURE', 'Transaction does not match the submitted signature');
  if (!tx.meta || tx.meta.err !== null) return fail('TX_FAILED', `Transaction failed on-chain: ${JSON.stringify(tx.meta?.err ?? 'no meta')}`);

  const touchedMints = new Set([...(tx.meta.preTokenBalances ?? []), ...(tx.meta.postTokenBalances ?? [])].map((b) => b.mint));
  if (!touchedMints.has(exp.mint)) return fail('WRONG_MINT', 'Transaction did not move USDC');

  const recipient = ownerDelta(tx, exp.recipient, exp.mint);
  if (recipient.decimals !== undefined && recipient.decimals !== exp.decimals) {
    return fail('WRONG_DECIMALS', `Mint has ${recipient.decimals} decimals, expected ${exp.decimals}`);
  }
  if (recipient.delta === 0n) return fail('WRONG_RECIPIENT', 'SolUPI treasury did not receive USDC');
  if (recipient.delta !== exp.amount) {
    return fail('WRONG_AMOUNT', `Treasury received ${recipient.delta} base units, expected ${exp.amount}`);
  }

  const deskFunded = deskFundedOverride ?? exp.deskFunded;
  const signer = tx.transaction.message.accountKeys.find((k) => k.pubkey === exp.sender);

  // The mode comes from what the chain shows, not from server memory: a SOL payment
  // must still verify after a restart or after its quote expired.
  const direct = ownerDelta(tx, exp.sender, exp.mint).delta === -exp.amount;
  if (!direct) {
    if (!deskFunded) return fail('WRONG_SENDER', 'USDC did not come from the paying wallet');
    const desk = ownerDelta(tx, deskFunded.deskAddress, exp.mint);
    if (desk.delta !== -exp.amount) return fail('WRONG_SENDER', 'USDC did not come from the paying wallet or the swap desk');

    if (!signer?.signer) return fail('SENDER_NOT_SIGNER', 'Paying wallet did not sign the transaction');

    // The desk only signs transactions it built (which include the payer's SOL leg), so its
    // signature is the main guarantee. When the quoted amount is still known, check it too.
    if (deskFunded.solAmount > 0n) {
      const payerIdx = tx.transaction.message.accountKeys.findIndex((k) => k.pubkey === exp.sender);
      const lamportsLost = BigInt(tx.meta.preBalances?.[payerIdx] ?? 0) - BigInt(tx.meta.postBalances?.[payerIdx] ?? 0);
      if (lamportsLost < deskFunded.solAmount) {
        return fail('SHORT_SOL', `Paying wallet lost ${lamportsLost} lamports, expected at least ${deskFunded.solAmount}`);
      }
    }
    if (deskFunded.token) {
      const { mint, amount } = deskFunded.token;
      const sent = -ownerDelta(tx, exp.sender, mint).delta;
      const received = ownerDelta(tx, deskFunded.deskAddress, mint).delta;
      if (sent < amount || received < amount) {
        return fail('SHORT_TOKEN', `Desk received ${received} of ${mint} from the payer (sent ${sent}), expected at least ${amount}`);
      }
    }
  } else if (!signer?.signer) {
    return fail('SENDER_NOT_SIGNER', 'Paying wallet did not sign the transaction');
  }

  if (!memos(tx).some((m) => m === exp.memo)) return fail('MISSING_MEMO', `Transaction memo is not ${exp.memo}`);

  return { ok: true };
}
