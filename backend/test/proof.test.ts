import assert from 'node:assert/strict';
import { describe, it, beforeEach } from 'node:test';
import { env } from '../src/config/env.js';
import { toPaymentDto } from '../src/services/payment/dto.js';
import {
  clearProofCache,
  getCachedProof,
  getPaymentProof,
} from '../src/services/payment/proofService.js';
import { HttpError } from '../src/utils/errors.js';
import type { Payment } from '../src/db/schema.js';

function makeMockPayment(overrides: Partial<Payment> = {}): Payment {
  return {
    id: 'SP-PROOF-TEST-1',
    userId: '00000000-0000-0000-0000-000000000000',
    merchantName: 'Chai Point',
    merchantUpi: 'chaipoint@upi',
    inrAmount: '500.00',
    usdcAmount: '5.590000',
    exchangeRate: '89.4500',
    payToken: 'USDC',
    solLamports: null,
    payMint: null,
    payTokenAmount: null,
    deskFeePerMille: null,
    solanaTxSignature: '5'.repeat(88),
    solanaStatus: 'CONFIRMED',
    upiUri: 'upi://pay?pa=chaipoint@upi&pn=Chai%20Point&am=500.00&tr=SP-PROOF-TEST-1',
    upiStatus: 'CONFIRMED',
    upiReference: '412389123456',
    upiConfirmationSource: 'operator',
    upiProofFileId: 'tele_file_abc123',
    upiApprovedBy: '1000000001',
    payerContact: '+919876543210',
    messageStatus: 'SENT',
    status: 'COMPLETED',
    failureReason: null,
    createdAt: new Date('2026-10-30T10:00:00Z'),
    updatedAt: new Date('2026-10-30T10:05:00Z'),
    expiresAt: new Date('2026-10-30T10:35:00Z'),
    completedAt: new Date('2026-10-30T10:05:00Z'),
    ...overrides,
  };
}

describe('G14 Proof & DTO security', () => {
  beforeEach(() => {
    clearProofCache();
  });

  it('Payment DTO adds upiProofAvailable and waitingForUpiSince, and NEVER leaks upiProofFileId or bot token', () => {
    const paymentWithProof = makeMockPayment({ upiProofFileId: 'secret_file_id_xyz' });
    const waitingSince = '2026-10-30T10:02:00.000Z';
    const dto = toPaymentDto(paymentWithProof, waitingSince);

    // DTO must have upiProofAvailable: true
    assert.equal(dto.upiProofAvailable, true);
    assert.equal(dto.waitingForUpiSince, waitingSince);
    assert.equal(dto.upiReference, '412389123456');
    assert.equal(dto.upiConfirmationSource, 'operator');

    // SECURITY: The DTO never contains upiProofFileId or the bot token
    assert.equal((dto as any).upiProofFileId, undefined);
    const serialized = JSON.stringify(dto);
    assert.ok(!serialized.includes('secret_file_id_xyz'), 'file_id must not leak into DTO');
    if (env.TELEGRAM_BOT_TOKEN) {
      assert.ok(!serialized.includes(env.TELEGRAM_BOT_TOKEN), 'bot token must not leak into DTO');
    }

    // Payment without proof
    const paymentNoProof = makeMockPayment({ upiProofFileId: null });
    const dtoNoProof = toPaymentDto(paymentNoProof);
    assert.equal(dtoNoProof.upiProofAvailable, false);
    assert.equal(dtoNoProof.waitingForUpiSince, null);
    assert.equal((dtoNoProof as any).upiProofFileId, undefined);
  });

  it('The proof route returns 404 NO_PROOF without a proof', async () => {
    const paymentNoProof = makeMockPayment({ upiProofFileId: null });
    await assert.rejects(
      async () => {
        await getPaymentProof('SP-NO-PROOF', {
          getPayment: async () => paymentNoProof,
        });
      },
      (err: any) => {
        assert.ok(err instanceof HttpError);
        assert.equal(err.status, 404);
        assert.equal(err.code, 'NO_PROOF');
        return true;
      },
    );
  });

  it('The Telegram URL never reaches the response or the logs on a fetch error (mock fetch)', async () => {
    const secretToken = 'bot999999:SECRET_MOCK_TELEGRAM_TOKEN';
    const originalToken = env.TELEGRAM_BOT_TOKEN;
    (env as any).TELEGRAM_BOT_TOKEN = secretToken;

    const capturedLogs: string[] = [];
    const origWarn = console.warn;
    const origError = console.error;
    const origLog = console.log;

    console.warn = (...args: any[]) => capturedLogs.push(args.join(' '));
    console.error = (...args: any[]) => capturedLogs.push(args.join(' '));
    console.log = (...args: any[]) => capturedLogs.push(args.join(' '));

    try {
      const mockFetchThatFails: typeof fetch = async (url) => {
        // Mock a fetch throwing an error containing the sensitive url
        throw new Error(`Connection failed to ${url}`);
      };

      const payment = makeMockPayment({ id: 'SP-ERR-1', upiProofFileId: 'file_id_error' });

      await assert.rejects(
        async () => {
          await getPaymentProof('SP-ERR-1', {
            getPayment: async () => payment,
            fetch: mockFetchThatFails,
          });
        },
        (err: any) => {
          assert.ok(err instanceof HttpError);
          assert.equal(err.status, 502);
          assert.equal(err.code, 'PROOF_UNAVAILABLE');
          // Error message must not contain token or Telegram URL
          assert.ok(!err.message.includes(secretToken), 'Error message must not contain token');
          assert.ok(!err.message.includes('api.telegram.org'), 'Error message must not contain Telegram URL');
          return true;
        },
      );

      // Verify captured logs
      for (const logLine of capturedLogs) {
        assert.ok(!logLine.includes(secretToken), `Log line leaked token: ${logLine}`);
        assert.ok(!logLine.includes('api.telegram.org'), `Log line leaked Telegram URL: ${logLine}`);
      }
    } finally {
      (env as any).TELEGRAM_BOT_TOKEN = originalToken;
      console.warn = origWarn;
      console.error = origError;
      console.log = origLog;
    }
  });

  it('Successful proof download fetches from Telegram, returns content and caches in memory', async () => {
    const secretToken = 'bot123456:VALID_MOCK_TOKEN';
    const originalToken = env.TELEGRAM_BOT_TOKEN;
    (env as any).TELEGRAM_BOT_TOKEN = secretToken;

    let getFileCallCount = 0;
    let downloadCallCount = 0;

    const mockFetch = async (input: any): Promise<any> => {
      const url = String(input);
      if (url.includes('getFile')) {
        getFileCallCount++;
        return new Response(
          JSON.stringify({ ok: true, result: { file_path: 'photos/proof_123.jpg' } }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.includes('photos/proof_123.jpg')) {
        downloadCallCount++;
        return new Response(Buffer.from('fake_image_bytes_here'), {
          status: 200,
          headers: { 'content-type': 'image/jpeg' },
        });
      }
      return new Response('Not found', { status: 404 });
    };

    const payment = makeMockPayment({ id: 'SP-CACHE-1', upiProofFileId: 'valid_file_id' });

    try {
      // 1. First fetch: reaches network
      const res1 = await getPaymentProof('SP-CACHE-1', {
        getPayment: async () => payment,
        fetch: mockFetch,
      });
      assert.equal(res1.contentType, 'image/jpeg');
      assert.equal(res1.buffer.toString(), 'fake_image_bytes_here');
      assert.equal(getFileCallCount, 1);
      assert.equal(downloadCallCount, 1);

      // Verify it is in cache
      const cached = getCachedProof('SP-CACHE-1');
      assert.ok(cached);
      assert.equal(cached.buffer.toString(), 'fake_image_bytes_here');

      // 2. Second fetch: served from in-memory cache, no fetch called
      const res2 = await getPaymentProof('SP-CACHE-1', {
        getPayment: async () => payment,
        fetch: mockFetch,
      });
      assert.equal(res2.buffer.toString(), 'fake_image_bytes_here');
      assert.equal(getFileCallCount, 1);
      assert.equal(downloadCallCount, 1);
    } finally {
      (env as any).TELEGRAM_BOT_TOKEN = originalToken;
    }
  });

  it('In-memory cache does not cache images larger than 2MB', async () => {
    const secretToken = 'bot123456:VALID_MOCK_TOKEN';
    const originalToken = env.TELEGRAM_BOT_TOKEN;
    (env as any).TELEGRAM_BOT_TOKEN = secretToken;

    const bigBuffer = Buffer.alloc(2.5 * 1024 * 1024, 0xaa); // 2.5 MB

    const mockFetch = async (input: any): Promise<any> => {
      const url = String(input);
      if (url.includes('getFile')) {
        return new Response(
          JSON.stringify({ ok: true, result: { file_path: 'photos/big.jpg' } }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(bigBuffer, {
        status: 200,
        headers: { 'content-type': 'image/jpeg' },
      });
    };

    const payment = makeMockPayment({ id: 'SP-BIG-1', upiProofFileId: 'big_file_id' });

    try {
      const res = await getPaymentProof('SP-BIG-1', {
        getPayment: async () => payment,
        fetch: mockFetch,
      });
      assert.equal(res.buffer.byteLength, bigBuffer.byteLength);

      // Must NOT be stored in cache because > 2 MB
      const cached = getCachedProof('SP-BIG-1');
      assert.equal(cached, undefined);
    } finally {
      (env as any).TELEGRAM_BOT_TOKEN = originalToken;
    }
  });
});
