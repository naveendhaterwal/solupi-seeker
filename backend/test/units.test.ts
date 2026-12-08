import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { canTransition, TERMINAL, TRANSITIONS } from '../src/services/payment/stateMachine.ts';
import { generatePaymentLink, UpiValidationError } from '../src/services/upi/upiService.ts';
import { fromBaseUnits, toBaseUnits } from '../src/utils/money.ts';

describe('base units', () => {
  it('converts without floating point', () => {
    assert.equal(toBaseUnits('11.18', 6), 11_180_000n);
    assert.equal(toBaseUnits('11.180000', 6), 11_180_000n);
    assert.equal(toBaseUnits(0.1 + 0.2, 6), 300_000n); // 0.30000000000000004 → toFixed(6)
    assert.equal(toBaseUnits('1000', 6), 1_000_000_000n);
    assert.equal(fromBaseUnits(11_180_000n, 6), '11.18');
  });
  it('refuses more precision than the mint has', () => assert.throws(() => toBaseUnits('1.0000001', 6)));
});

describe('UPI link', () => {
  it('builds an NPCI intent URI', () => {
    assert.equal(
      generatePaymentLink({ payeeVpa: 'merchant@upi', payeeName: 'SolUPI Cafe', amountInr: 1000, reference: 'SP-ABCDEFGH' }),
      'upi://pay?pa=merchant%40upi&pn=SolUPI%20Cafe&am=1000.00&cu=INR&tn=SolUPI%20SP-ABCDEFGH&tr=SP-ABCDEFGH',
    );
  });
  it('rejects bad payment details', () => {
    assert.throws(() => generatePaymentLink({ payeeVpa: 'nope', payeeName: 'X', amountInr: 1, reference: 'SP-A' }), UpiValidationError);
    assert.throws(() => generatePaymentLink({ payeeVpa: 'a@upi', payeeName: 'X', amountInr: 0, reference: 'SP-A' }), UpiValidationError);
    assert.throws(() => generatePaymentLink({ payeeVpa: 'ab@upi', payeeName: 'X', amountInr: 200_000, reference: 'SP-A' }), UpiValidationError);
  });
});

describe('state machine', () => {
  it('walks the happy path', () => {
    const path = ['CREATED', 'SOLANA_PENDING', 'SOLANA_CONFIRMED', 'UPI_LINK_CREATED', 'MESSAGE_SENT', 'WAITING_FOR_UPI', 'UPI_CONFIRMED', 'COMPLETED'] as const;
    for (let i = 1; i < path.length; i++) assert.ok(canTransition(path[i - 1]!, path[i]!), `${path[i - 1]} → ${path[i]}`);
  });
  it('cannot skip Solana verification', () => {
    assert.equal(canTransition('CREATED', 'SOLANA_CONFIRMED'), false);
    assert.equal(canTransition('SOLANA_PENDING', 'UPI_LINK_CREATED'), false);
    assert.equal(canTransition('CREATED', 'COMPLETED'), false);
  });
  it('cannot cancel once USDC is moving', () => assert.equal(canTransition('SOLANA_PENDING', 'CANCELLED'), false));
  it('terminal states go nowhere', () => {
    for (const s of TERMINAL) assert.deepEqual(TRANSITIONS[s], []);
    assert.ok(TERMINAL.has('COMPLETED') && TERMINAL.has('SOLANA_FAILED') && !TERMINAL.has('MESSAGE_FAILED'));
  });
});

describe('base58 lengths', async () => {
  const { isPublicKey, isSignature } = await import('../src/utils/base58.ts');
  it('accepts real keys and signatures', () => {
    assert.ok(isPublicKey('4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU'));
    assert.ok(isPublicKey('11111111111111111111111111111111'));
    assert.ok(isSignature('5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW'));
  });
  it('rejects base58 of the wrong size', () => {
    assert.equal(isSignature('fmXf4Ge2VFULCeUVKnhgo9mn3pjMJM5jzjzsP2MNik86NSahbYtUqZfKgt7AFYX9fCgDnyqDf2FwyHyBMM9MjsYn'), false);
    assert.equal(isPublicKey('0xabc'), false);
  });
});

describe('payment message builder', async () => {
  const { buildPaymentMessage } = await import('../src/services/messaging/paymentMessageBuilder.ts');
  it('builds standardized SolUPI WhatsApp / message notification copy', () => {
    const msg = buildPaymentMessage({
      merchantName: 'ABC STORE',
      amountInr: 500,
      upiLink: 'upi://pay?pa=merchant@okaxis&am=500',
      paymentId: 'SP-12345678',
    });
    assert.ok(msg.includes('SolUPI payment request'));
    assert.ok(msg.includes('Merchant: ABC STORE'));
    assert.ok(msg.includes('Amount: ₹500'));
    assert.ok(msg.includes('Pay ₹500: upi://pay?pa=merchant@okaxis&am=500'));
    assert.ok(msg.includes('Powered by SolUPI'));
  });
  it('formats decimal paise properly', () => {
    const msg = buildPaymentMessage({
      merchantName: 'Coffee House',
      amountInr: 250.5,
      upiLink: 'upi://pay?pa=coffee@okhdfcbank&am=250.50',
      paymentId: 'SP-87654321',
    });
    assert.ok(msg.includes('Amount: ₹250.50'));
    assert.ok(msg.includes('Pay ₹250.50: upi://pay?pa=coffee@okhdfcbank&am=250.50'));
  });
});

describe('telegram service', async () => {
  const { telegramService } = await import('../src/services/messaging/telegramService.ts');
  it('manages subscribers cleanly', () => {
    const testChatId = 'test_chat_999';
    telegramService.addSubscriber({
      chatId: testChatId,
      username: 'testuser',
      firstName: 'Test',
      subscribedAt: new Date().toISOString(),
    });
    const subs = telegramService.getSubscribers();
    assert.ok(subs.some((s) => String(s.chatId) === testChatId));

    telegramService.removeSubscriber(testChatId);
    const updatedSubs = telegramService.getSubscribers();
    assert.ok(!updatedSubs.some((s) => String(s.chatId) === testChatId));
  });

  it('supports approval handler with custom transaction ID reference', async () => {
    let approvedPaymentId = '';
    let approvedRef: string | undefined = '';
    telegramService.setApprovalHandler(async (id, ref) => {
      approvedPaymentId = id;
      approvedRef = ref;
    });
    // @ts-expect-error accessing private property for test verification
    await telegramService.approvalHandler?.('SP-TEST1234', '412389123456');
    assert.equal(approvedPaymentId, 'SP-TEST1234');
    assert.equal(approvedRef, '412389123456');
  });
});

describe('OCR transaction ID extraction', async () => {
  const { parseUpiTransactionId } = await import('../src/services/ocr/ocrService.ts');

  it('extracts Google Pay style UPI transaction ID', () => {
    const text = 'Payment to SolUPI Cafe\n₹500.00\nCompleted\nUPI transaction ID: 412389123456\nTo: merchant@okaxis';
    assert.equal(parseUpiTransactionId(text), '412389123456');
  });

  it('extracts PhonePe style UTR number', () => {
    const text = 'Transaction Successful\nDebited from State Bank of India\nUTR: 498765432109\nPaid to Chai Point';
    assert.equal(parseUpiTransactionId(text), '498765432109');
  });

  it('extracts Paytm style UPI Ref No', () => {
    const text = 'Money Sent Successfully\nUPI Ref No: 456789123450\nRef ID: PT123847';
    assert.equal(parseUpiTransactionId(text), '456789123450');
  });

  it('extracts standalone 12-digit UTR', () => {
    const text = 'Your payment was successful.\nReference 412345678901.';
    assert.equal(parseUpiTransactionId(text), '412345678901');
  });

  it('extracts spaced 12-digit UTR', () => {
    const text = 'Transaction ID: 4123 4567 8901';
    assert.equal(parseUpiTransactionId(text), '412345678901');
  });

  it('returns null if no transaction ID is found', () => {
    const text = 'Hello world, this is a random receipt with no numbers.';
    assert.equal(parseUpiTransactionId(text), null);
  });
});

describe('backend fee & quote', async () => {
  const { calculateFeeInr, quoteInr } = await import('../src/services/quote/quoteService.ts');

  it('calculates 0.5% fee with ₹1.00 minimum', () => {
    // ₹240 gives ₹1.20
    assert.equal(calculateFeeInr(240), 1.2);
    // ₹100 gives ₹1.00 (the minimum)
    assert.equal(calculateFeeInr(100), 1.0);
    // ₹10 gives ₹1.00 minimum
    assert.equal(calculateFeeInr(10), 1.0);
    // ₹1000 gives ₹5.00
    assert.equal(calculateFeeInr(1000), 5.0);
  });

  it('prices INR in USDC including fee', async () => {
    const q240 = await quoteInr(240);
    assert.equal(q240.inrAmount, 240);
    assert.equal(q240.feeInr, 1.2);
    // USDC charged = (inrAmount + feeInr) / rate
    assert.ok(q240.usdcAmount > 0);
    const expectedCents240 = Math.ceil(Math.round((240 + 1.2) * 100) / q240.exchangeRate - 1e-9);
    assert.equal(q240.usdcAmount, expectedCents240 / 100);

    const q100 = await quoteInr(100);
    assert.equal(q100.inrAmount, 100);
    assert.equal(q100.feeInr, 1.0);
    const expectedCents100 = Math.ceil(Math.round((100 + 1.0) * 100) / q100.exchangeRate - 1e-9);
    assert.equal(q100.usdcAmount, expectedCents100 / 100);
  });
});


