import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { env } from '../src/config/env.js';
import {
  operatorConfirmUpi,
  operatorRejectUpi,
} from '../src/services/payment/orchestrator.js';
import {
  checkAmountInText,
  checkPayeeInText,
  telegramService,
} from '../src/services/messaging/telegramService.js';
import { HttpError } from '../src/utils/errors.js';
import type { Payment } from '../src/db/schema.js';

function makeMockPayment(overrides: Partial<Payment> = {}): Payment {
  return {
    id: 'SP-TEST1234',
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
    upiUri: 'upi://pay?pa=chaipoint@upi&pn=Chai%20Point&am=500.00&tr=SP-TEST1234',
    upiStatus: 'PENDING',
    upiReference: null,
    upiConfirmationSource: null,
    upiProofFileId: null,
    upiApprovedBy: null,
    payerContact: '+919876543210',
    messageStatus: 'SENT',
    status: 'WAITING_FOR_UPI',
    failureReason: null,
    createdAt: new Date('2026-10-30T10:00:00Z'),
    updatedAt: new Date('2026-10-30T10:05:00Z'),
    expiresAt: new Date('2026-10-30T10:35:00Z'),
    completedAt: null,
    ...overrides,
  };
}

describe('operator settlement: operatorConfirmUpi', () => {
  it('approve without a UTR is refused (empty or missing)', async () => {
    const payment = makeMockPayment();
    await assert.rejects(
      async () => {
        await operatorConfirmUpi('SP-TEST1234', { utr: '' }, {
          getPayment: async () => payment,
        });
      },
      (err: any) => {
        assert.ok(err instanceof HttpError);
        assert.equal(err.status, 400);
        assert.equal(err.code, 'INVALID_UTR');
        return true;
      },
    );
  });

  it('approve with invalid UTR (not 12 digits) is refused', async () => {
    const payment = makeMockPayment();
    for (const badUtr of ['123', '12345678901', '1234567890123', 'abcdefghijkl']) {
      await assert.rejects(
        async () => {
          await operatorConfirmUpi('SP-TEST1234', { utr: badUtr }, {
            getPayment: async () => payment,
          });
        },
        (err: any) => {
          assert.ok(err instanceof HttpError);
          assert.equal(err.status, 400);
          assert.equal(err.code, 'INVALID_UTR');
          return true;
        },
      );
    }
  });

  it('approve on a non-waiting payment is refused', async () => {
    for (const nonWaitingStatus of ['CREATED', 'SOLANA_PENDING', 'UPI_LINK_CREATED', 'UPI_FAILED'] as const) {
      const payment = makeMockPayment({ status: nonWaitingStatus });
      await assert.rejects(
        async () => {
          await operatorConfirmUpi('SP-TEST1234', { utr: '123456789012' }, {
            getPayment: async () => payment,
          });
        },
        (err: any) => {
          assert.ok(err instanceof HttpError);
          assert.equal(err.status, 409);
          assert.equal(err.code, 'INVALID_STATUS');
          assert.ok(err.message.includes('must be WAITING_FOR_UPI'));
          return true;
        },
      );
    }
  });

  it('a duplicate UTR is refused (pre-check finds used UTR)', async () => {
    const payment = makeMockPayment();
    const mockDb = {
      select: () => ({
        from: () => ({
          where: async () => [{ id: 'SP-OTHER5678' }], // already exists!
        }),
      }),
    } as any;

    await assert.rejects(
      async () => {
        await operatorConfirmUpi('SP-TEST1234', { utr: '123456789012' }, {
          getPayment: async () => payment,
          db: mockDb,
        });
      },
      (err: any) => {
        assert.ok(err instanceof HttpError);
        assert.equal(err.status, 409);
        assert.equal(err.code, 'UTR_ALREADY_USED');
        assert.equal(err.message, 'UTR already used');
        return true;
      },
    );
  });

  it('a 23505 error maps to "UTR already used"', async () => {
    const payment = makeMockPayment();
    const mockDb = {
      select: () => ({
        from: () => ({
          where: async () => [], // passes pre-check
        }),
      }),
    } as any;

    const mockTransition = async () => {
      // Simulate PostgreSQL unique violation on upiReference unique index
      const pgError: any = new Error('duplicate key value violates unique constraint "payments_upi_reference_unique"');
      pgError.code = '23505';
      throw pgError;
    };

    await assert.rejects(
      async () => {
        await operatorConfirmUpi('SP-TEST1234', { utr: '123456789012' }, {
          getPayment: async () => payment,
          db: mockDb,
          transition: mockTransition as any,
        });
      },
      (err: any) => {
        assert.ok(err instanceof HttpError);
        assert.equal(err.status, 409);
        assert.equal(err.code, 'UTR_ALREADY_USED');
        assert.equal(err.message, 'UTR already used');
        return true;
      },
    );
  });

  it('a happy path ends in COMPLETED with source operator', async () => {
    const payment = makeMockPayment();
    const transitions: Array<{ to: string; patch?: any }> = [];

    const mockDb = {
      select: () => ({
        from: () => ({
          where: async () => [], // no duplicate
        }),
      }),
    } as any;

    const mockTransition = async (_id: string, to: string, opts: any) => {
      transitions.push({ to, patch: opts?.patch });
      return {
        ...payment,
        status: to,
        ...opts?.patch,
      };
    };

    const result = await operatorConfirmUpi(
      'SP-TEST1234',
      {
        utr: '987654321098',
        proofFileId: 'tele_file_abc123',
        approverChatId: '1000000001',
        ocrAmountMatched: true,
      },
      {
        getPayment: async () => payment,
        db: mockDb,
        transition: mockTransition as any,
      },
    );

    assert.equal(transitions.length, 2);
    assert.equal(transitions[0]?.to, 'UPI_CONFIRMED');
    assert.equal(transitions[0]?.patch?.upiReference, '987654321098');
    assert.equal(transitions[0]?.patch?.upiConfirmationSource, 'operator');
    assert.equal(transitions[0]?.patch?.upiProofFileId, 'tele_file_abc123');
    assert.equal(transitions[0]?.patch?.upiApprovedBy, '1000000001');

    assert.equal(transitions[1]?.to, 'COMPLETED');
    assert.equal(result.status, 'COMPLETED');
  });

  it('is idempotent: calling again with same UTR returns payment without error', async () => {
    const payment = makeMockPayment({
      status: 'COMPLETED',
      upiReference: '987654321098',
      upiConfirmationSource: 'operator',
    });

    const result = await operatorConfirmUpi(
      'SP-TEST1234',
      { utr: '987654321098' },
      { getPayment: async () => payment },
    );
    assert.equal(result.status, 'COMPLETED');
    assert.equal(result.upiReference, '987654321098');
  });
});

describe('operator settlement: operatorRejectUpi', () => {
  it('rejects a non-waiting payment', async () => {
    const payment = makeMockPayment({ status: 'CREATED' });
    await assert.rejects(
      async () => {
        await operatorRejectUpi('SP-TEST1234', 'Can not pay', '1000000001', {
          getPayment: async () => payment,
        });
      },
      (err: any) => {
        assert.ok(err instanceof HttpError);
        assert.equal(err.status, 409);
        return true;
      },
    );
  });

  it('marks a waiting payment as UPI_FAILED with reason', async () => {
    const payment = makeMockPayment();
    let recordedPatch: any = null;
    const mockTransition = async (_id: string, to: string, opts: any) => {
      recordedPatch = opts?.patch;
      return { ...payment, status: to, ...opts?.patch };
    };

    const res = await operatorRejectUpi('SP-TEST1234', 'Merchant QR expired', '1000000001', {
      getPayment: async () => payment,
      transition: mockTransition as any,
    });

    assert.equal(res.status, 'UPI_FAILED');
    assert.equal(recordedPatch?.failureReason, 'Merchant QR expired');
    assert.equal(recordedPatch?.upiApprovedBy, '1000000001');
  });
});

describe('operator settlement: TelegramService permissions and matching', () => {
  const AUTHORIZED_ID = '1000000001';
  const ATTACKER_ID = '999999999';

  it('isApprover returns true only for chat IDs in TELEGRAM_APPROVER_IDS', () => {
    const prev = env.telegramApproverIds;
    try {
      (env as any).telegramApproverIds = [AUTHORIZED_ID];
      assert.equal(telegramService.isApprover(AUTHORIZED_ID), true);
      assert.equal(telegramService.isApprover(Number(AUTHORIZED_ID)), true);
      assert.equal(telegramService.isApprover(ATTACKER_ID), false);
    } finally {
      (env as any).telegramApproverIds = prev;
    }
  });

  it('payment cards go only to approvers, never to every /start subscriber', async () => {
    const prevIds = env.telegramApproverIds;
    const prevToken = env.TELEGRAM_BOT_TOKEN;
    const origSubs = telegramService.getSubscribers;
    const origSend = telegramService.sendMessage;
    const sentTo: string[] = [];
    try {
      (env as any).telegramApproverIds = [AUTHORIZED_ID];
      (env as any).TELEGRAM_BOT_TOKEN = 'test-token'; // never used: sendMessage is stubbed
      telegramService.getSubscribers = () => [
        { chatId: AUTHORIZED_ID, subscribedAt: '' },
        { chatId: ATTACKER_ID, subscribedAt: '' },
      ] as any;
      telegramService.sendMessage = (async (chatId: number | string) => {
        sentTo.push(String(chatId));
        return { result: { message_id: 1 } };
      }) as any;

      await telegramService.sendPaymentRequest({
        payerContact: null,
        merchantName: 'Test',
        amountInr: 10,
        upiLink: 'upi://pay?pa=test@upi',
        paymentId: 'SP-TEST1234',
      });
      assert.deepEqual(sentTo, [AUTHORIZED_ID]);
    } finally {
      (env as any).telegramApproverIds = prevIds;
      (env as any).TELEGRAM_BOT_TOKEN = prevToken;
      telegramService.getSubscribers = origSubs;
      telegramService.sendMessage = origSend;
    }
  });

  it('a non-approver presses a button → "Not authorised" and no state change', async () => {
    const prev = env.telegramApproverIds;
    try {
      (env as any).telegramApproverIds = [AUTHORIZED_ID];

      let answeredText = '';
      let stateChanged = false;

      // Spy on answerCallback
      const origAnswer = telegramService.answerCallback;
      telegramService.answerCallback = async (_id, text) => {
        answeredText = text;
      };

      telegramService.setOperatorHandlers(
        async () => {
          stateChanged = true;
        },
        async () => {
          stateChanged = true;
        },
      );

      await telegramService.handleCallback({
        id: 'cb_attack_1',
        data: 'ok:SP-TEST1234:123456789012',
        message: {
          chat: { id: ATTACKER_ID },
          message_id: 101,
        },
      });

      assert.equal(answeredText, 'Not authorised');
      assert.equal(stateChanged, false, 'No state change must occur on unauthorized callback');

      // Also try reject button
      await telegramService.handleCallback({
        id: 'cb_attack_2',
        data: 'reject:SP-TEST1234',
        message: {
          chat: { id: ATTACKER_ID },
          message_id: 102,
        },
      });

      assert.equal(answeredText, 'Not authorised');
      assert.equal(stateChanged, false);

      telegramService.answerCallback = origAnswer;
    } finally {
      (env as any).telegramApproverIds = prev;
    }
  });

  it('a non-approver sends a message or command → "Not authorised" and no state change', async () => {
    const prev = env.telegramApproverIds;
    try {
      (env as any).telegramApproverIds = [AUTHORIZED_ID];

      let sentMessageText = '';
      let stateChanged = false;

      const origSend = telegramService.sendMessage;
      telegramService.sendMessage = async (_chatId, text) => {
        sentMessageText = text;
        return { ok: true, result: { message_id: 999 } };
      };

      telegramService.setOperatorHandlers(async () => {
        stateChanged = true;
      });

      await telegramService.handleMessage({
        message_id: 201,
        chat: { id: ATTACKER_ID },
        text: '/approve SP-TEST1234 123456789012',
      });

      assert.ok(sentMessageText.includes('Not authorised'));
      assert.equal(stateChanged, false);

      telegramService.sendMessage = origSend;
    } finally {
      (env as any).telegramApproverIds = prev;
    }
  });

  it('a reply photo is matched to the right payment, and there is no lastPaymentIdForChat fallback', async () => {
    const prev = env.telegramApproverIds;
    try {
      (env as any).telegramApproverIds = [AUTHORIZED_ID];

      let processedPaymentId = '';
      const origProcess = telegramService.processScreenshotResult;
      telegramService.processScreenshotResult = async (_chat, paymentId) => {
        processedPaymentId = paymentId;
      };

      const origSend = telegramService.sendMessage;
      let lastSent = '';
      telegramService.sendMessage = async (_chatId, text) => {
        lastSent = text;
        return { ok: true, result: { message_id: 1 } };
      };

      // 1. Send an unattached photo without reply or awaitingProof
      await telegramService.handlePhoto(
        {
          message_id: 301,
          chat: { id: AUTHORIZED_ID },
        },
        'file_unattached',
      );
      assert.ok(
        lastSent.includes('Please tap') && lastSent.includes('Attach payment screenshot'),
        'Must request explicit attachment or reply; no silent fallback',
      );
      assert.equal(processedPaymentId, '');

      // 2. Photo sent as a reply to payment message SP-REPLY99
      // Mock fetch for telegram getFile/download
      const origFetch = globalThis.fetch;
      globalThis.fetch = async (url: any) => {
        if (String(url).includes('getFile')) {
          return new Response(JSON.stringify({ ok: true, result: { file_path: 'photo.jpg' } }), { status: 200 });
        }
        if (String(url).includes('photo.jpg')) {
          return new Response(Buffer.from('fake_image_bytes'), { status: 200 });
        }
        return new Response('{}', { status: 200 });
      };

      await telegramService.handlePhoto(
        {
          message_id: 302,
          chat: { id: AUTHORIZED_ID },
          reply_to_message: {
            message_id: 250,
            text: 'Payment ID: SP-REPLY99\nAmount: 500',
          },
        },
        'file_reply_1',
      );

      assert.equal(processedPaymentId, 'SP-REPLY99', 'Matched payment from reply_to_message');

      // Verify that there is no lastPaymentIdForChat property on TelegramService
      assert.equal((telegramService as any).lastPaymentIdForChat, undefined);

      telegramService.processScreenshotResult = origProcess;
      telegramService.sendMessage = origSend;
      globalThis.fetch = origFetch;
    } finally {
      (env as any).telegramApproverIds = prev;
    }
  });

  it('OCR helpers: checkAmountInText and checkPayeeInText', () => {
    assert.equal(checkAmountInText('Payment successful ₹500 to Merchant', 500), true);
    assert.equal(checkAmountInText('Rs. 500.00 debited from bank', 500), true);
    assert.equal(checkAmountInText('Paid 250.50 via UPI', 250.5), true);
    assert.equal(checkAmountInText('Paid ₹100 to someone', 500), false);

    assert.equal(checkPayeeInText('Sent to chaipoint@upi', 'chaipoint@upi', 'Chai Point'), true);
    assert.equal(checkPayeeInText('Paid to Chai Point', 'chaipoint@upi', 'Chai Point'), true);
    assert.equal(checkPayeeInText('Paid to Amazon Pay', 'chaipoint@upi', 'Chai Point'), false);
  });
});
