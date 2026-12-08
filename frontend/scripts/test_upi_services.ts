import assert from 'node:assert';
import { parseUpiQr, isValidUpiId, extractUpiHandle } from '../src/services/upi/upiQrParser';
import { resolveUpiHandle, resolveMerchantFromUpiQr } from '../src/services/upi/upiHandleResolver';

console.log('--- 1. Testing UPI ID Validation ---');
assert.strictEqual(isValidUpiId('merchant@okaxis'), true);
assert.strictEqual(isValidUpiId('abc@ybl'), true);
assert.strictEqual(isValidUpiId('john.doe-1@oksbi'), true);
assert.strictEqual(isValidUpiId('9876543210@paytm'), true);

// Invalid cases
assert.strictEqual(isValidUpiId(''), false);
assert.strictEqual(isValidUpiId('merchant'), false);
assert.strictEqual(isValidUpiId('@okaxis'), false);
assert.strictEqual(isValidUpiId('merchant@'), false);
assert.strictEqual(isValidUpiId('mer chant@okaxis'), false);
assert.strictEqual(isValidUpiId('merchant@@okaxis'), false);
console.log('✅ UPI ID validation passed.');

console.log('--- 2. Testing UPI Handle Extraction ---');
assert.strictEqual(extractUpiHandle('merchant@okaxis'), 'okaxis');
assert.strictEqual(extractUpiHandle('abc@ybl'), 'ybl');
assert.strictEqual(extractUpiHandle('STORE@OKHDFCBANK'), 'okhdfcbank');
assert.strictEqual(extractUpiHandle('invalid'), null);
console.log('✅ UPI handle extraction passed.');

console.log('--- 3. Testing UPI QR Parser ---');
// 3a. Standard full QR
const fullQr = 'upi://pay?pa=merchant@okaxis&pn=ABC%20STORE&am=500&cu=INR&tn=Order%20123&tr=REF987';
const parsedFull = parseUpiQr(fullQr);
assert.ok(parsedFull !== null);
assert.strictEqual(parsedFull.upiId, 'merchant@okaxis');
assert.strictEqual(parsedFull.merchantName, 'ABC STORE');
assert.strictEqual(parsedFull.amount, 500);
assert.strictEqual(parsedFull.currency, 'INR');
assert.strictEqual(parsedFull.transactionNote, 'Order 123');
assert.strictEqual(parsedFull.referenceId, 'REF987');
assert.strictEqual(parsedFull.upiHandle, 'okaxis');

// 3b. Plus-encoded spaces
const plusQr = 'upi://pay?pa=merchant@okaxis&pn=ABC+STORE&am=500.50';
const parsedPlus = parseUpiQr(plusQr);
assert.ok(parsedPlus !== null);
assert.strictEqual(parsedPlus.merchantName, 'ABC STORE');
assert.strictEqual(parsedPlus.amount, 500.5);

// 3c. No amount in QR
const noAmountQr = 'upi://pay?pa=merchant@okaxis&pn=Cafe';
const parsedNoAmount = parseUpiQr(noAmountQr);
assert.ok(parsedNoAmount !== null);
assert.strictEqual(parsedNoAmount.amount, undefined);

// 3d. Minimal valid QR
const minQr = 'upi://pay?pa=merchant@okaxis';
const parsedMin = parseUpiQr(minQr);
assert.ok(parsedMin !== null);
assert.strictEqual(parsedMin.upiId, 'merchant@okaxis');
assert.strictEqual(parsedMin.merchantName, undefined);
assert.strictEqual(parsedMin.amount, undefined);

// 3e. Invalid QRs
assert.strictEqual(parseUpiQr('https://example.com'), null);
assert.strictEqual(parseUpiQr('random text'), null);
assert.strictEqual(parseUpiQr('upi://pay?pn=Store'), null); // Missing pa
assert.strictEqual(parseUpiQr('upi://pay?pa='), null);
assert.strictEqual(parseUpiQr('upi://pay?pa=invalid'), null);
console.log('✅ UPI QR parsing passed.');

console.log('--- 4. Testing Provider & Bank Resolution ---');
// Known direct/co-branded bank handles
const okaxis = resolveUpiHandle('okaxis');
assert.strictEqual(okaxis.bankName, 'Axis Bank');
assert.strictEqual(okaxis.confidence, 'high');

const okhdfc = resolveUpiHandle('okhdfcbank');
assert.strictEqual(okhdfc.bankName, 'HDFC Bank');
assert.strictEqual(okhdfc.confidence, 'high');

const oksbi = resolveUpiHandle('oksbi');
assert.strictEqual(oksbi.bankName, 'State Bank of India');
assert.strictEqual(oksbi.confidence, 'high');

// SAFETY RULE: Aggregators / Multi-bank ecosystems must NOT claim bankName
const ybl = resolveUpiHandle('ybl');
assert.strictEqual(ybl.bankName, undefined);
assert.strictEqual(ybl.confidence, 'medium');

const ibl = resolveUpiHandle('ibl');
assert.strictEqual(ibl.bankName, undefined);
assert.strictEqual(ibl.confidence, 'medium');

// Unknown handle
const unknownHandle = resolveUpiHandle('randomunknownbank');
assert.strictEqual(unknownHandle.bankName, undefined);
assert.strictEqual(unknownHandle.providerName, undefined);
assert.strictEqual(unknownHandle.confidence, 'unknown');
console.log('✅ Provider & Bank resolution with Safety Rules passed.');

console.log('--- 5. Testing Merchant Display Model Generation ---');
const resolved = resolveMerchantFromUpiQr(parsedFull);
assert.strictEqual(resolved.name, 'ABC STORE');
assert.strictEqual(resolved.upiId, 'merchant@okaxis');
assert.strictEqual(resolved.upiHandle, 'okaxis');
assert.strictEqual(resolved.bankName, 'Axis Bank');
assert.strictEqual(resolved.bankConfidence, 'high');
assert.strictEqual(resolved.amount, 500);
assert.strictEqual(resolved.currency, 'INR');

// Test fallback name when pn is missing
const fallbackMerchant = resolveMerchantFromUpiQr(parsedMin);
assert.strictEqual(fallbackMerchant.name, 'Merchant');
assert.strictEqual(fallbackMerchant.upiId, 'merchant@okaxis');

console.log('✅ Merchant model generation passed.');
console.log('\n🎉 ALL UPI SERVICE TESTS PASSED SUCCESSFULLY!');
