import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { toLatestProof } from '../src/services/payment/paymentService.js';

describe('toLatestProof', () => {
  it('returns only the signature and time', () => {
    const at = new Date('2026-12-12T00:00:00Z');
    assert.deepEqual(toLatestProof({ solanaTxSignature: 'sig1', createdAt: at }), { signature: 'sig1', at: at.toISOString() });
  });
  it('is null when there is no confirmed payment or no signature', () => {
    assert.equal(toLatestProof(undefined), null);
    assert.equal(toLatestProof({ solanaTxSignature: null, createdAt: new Date() }), null);
  });
});
