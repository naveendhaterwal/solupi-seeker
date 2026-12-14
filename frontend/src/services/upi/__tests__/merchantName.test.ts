import assert from 'node:assert/strict';
import { parseUpiQr } from '../upiQrParser';
import { resolveMerchantFromUpiQr } from '../upiHandleResolver';
import { cleanPayeeName, payeeDisplayName } from '../merchantName';

/** Name the app shows for a scanned QR string. */
function nameOf(raw: string): string {
  const parsed = parseUpiQr(raw);
  assert.ok(parsed, `should parse: ${raw}`);
  return resolveMerchantFromUpiQr(parsed).name ?? '';
}

/** EMVCo TLV: tag + 2-digit length + value. */
const tlv = (tag: string, value: string) => `${tag}${String(value.length).padStart(2, '0')}${value}`;

const cases: [string, string, string][] = [
  ['UPI link with pn', 'upi://pay?pa=test@ybl&pn=Test%20Chai%20Stall&am=50', 'Test Chai Stall'],
  ['pn with + for spaces', 'upi://pay?pa=shop@okaxis&pn=Sharma+Sweets', 'Sharma Sweets'],
  ['ALL CAPS bank name is title-cased', 'upi://pay?pa=rk@oksbi&pn=RAMESH%20KUMAR', 'Ramesh Kumar'],
  ['mixed case kept', "upi://pay?pa=mcd@icici&pn=McDonald's", "McDonald's"],
  ['pn=null falls back to the phone number', 'upi://pay?pa=9876543210@slc&pn=null', '9876543210'],
  ['Paytm machine ID + generic pn', 'upi://pay?pa=paytmqr2810050501011abcde@paytm&pn=Paytm%20Merchant', 'Paytm merchant'],
  ['PhonePe Q-code + generic pn', 'upi://pay?pa=Q123456789@ybl&pn=PhonePeMerchant&mc=5411', 'PhonePe merchant'],
  ['readable UPI ID, no pn', 'upi://pay?pa=super.mart@okaxis', 'Super Mart'],
  ['pn repeats the UPI ID', 'upi://pay?pa=kirana@ybl&pn=kirana@ybl', 'Kirana'],
  ['bare UPI ID', 'gupta_general_store@okhdfcbank', 'Gupta General Store'],
  ['unknown handle machine ID', 'upi://pay?pa=bharatpe09087654321@yesbankltd', 'UPI merchant'],
  [
    'BharatQR tag 59',
    '000201' + tlv('26', tlv('00', 'A000000677010111') + tlv('01', 'chai.point@okaxis')) + tlv('52', '5814') + tlv('53', '356') + tlv('59', 'CHAI POINT') + tlv('60', 'BENGALURU'),
    'Chai Point',
  ],
  [
    'BharatQR with only the local-language name (tag 64)',
    '000201' + tlv('26', tlv('01', 'q987654321@ybl')) + tlv('64', tlv('00', 'HI') + tlv('01', 'शर्मा जी')),
    'शर्मा जी',
  ],
  [
    'BharatQR carrying a full upi:// link',
    '000201' + tlv('26', tlv('00', 'in.org.npci') + tlv('02', 'upi://pay?pa=ravi.tea@okicici&pn=Ravi%20Tea')) + tlv('59', 'RAVI TEA'),
    'Ravi Tea',
  ],
];

let failed = 0;
for (const [label, raw, want] of cases) {
  try {
    assert.equal(nameOf(raw), want);
  } catch (e) {
    failed++;
    console.error(`✗ ${label}:`, (e as Error).message);
  }
}

assert.equal(cleanPayeeName('  "Anand Bhavan" '), 'Anand Bhavan');
assert.equal(cleanPayeeName('N/A'), undefined);
assert.equal(cleanPayeeName('9876543210'), undefined);
assert.equal(payeeDisplayName('919876543210@paytm').name, '9876543210');
assert.equal(payeeDisplayName('Q12345678@ybl').source, 'app');
assert.equal(payeeDisplayName('x@ybl', 'Test Chai Stall').source, 'qr');

if (failed) {
  console.error(`${failed} of ${cases.length} QR cases failed`);
  process.exit(1);
}
console.log(`merchantName: ${cases.length} QR cases + 6 checks passed`);
