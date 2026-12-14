import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEE_WAIVER_SINCE, feeInrFor } from '../src/services/payment/dto.js';

const after = new Date(FEE_WAIVER_SINCE.getTime() + 1000);
const before = new Date(FEE_WAIVER_SINCE.getTime() - 1000);

test('SKR or Seeker owner (desk fee 0 on a swapped payment) pays no SolUPI fee', () => {
  assert.equal(feeInrFor({ payToken: 'SPL', deskFeePerMille: 0, createdAt: after }, 50), 0);
  assert.equal(feeInrFor({ payToken: 'SOL', deskFeePerMille: 0, createdAt: after }, 500), 0);
});

test('other tokens keep the 0.5% (min ₹1) fee', () => {
  assert.equal(feeInrFor({ payToken: 'SPL', deskFeePerMille: 5, createdAt: after }, 50), 1);
  assert.equal(feeInrFor({ payToken: 'SOL', deskFeePerMille: 5, createdAt: after }, 1000), 5);
});

test('direct USDC (desk fee 0 because no swap) still pays the SolUPI fee', () => {
  assert.equal(feeInrFor({ payToken: 'USDC', deskFeePerMille: 0, createdAt: after }, 50), 1);
});

test('rows made before the waiver keep the fee they were charged', () => {
  assert.equal(feeInrFor({ payToken: 'SPL', deskFeePerMille: 0, createdAt: before }, 50), 1);
});
