import assert from 'node:assert';
import { resolvePartyVisual } from '../brands';
import { extractPhoneNumberFromUpi, formatFallbackName, getInitials } from '../format';
import { parseUpiQr, resolveMerchantFromUpiQr } from '../../services/upi';

function runTests() {
  console.log('Running brand matching and visual resolution tests...');

  // 1. Amazon brand match with valid Amazon VPA
  const amazonVisual = resolvePartyVisual('amazonpay@okhdfcbank', 'Amazon');
  assert.strictEqual(amazonVisual.kind, 'brand');
  assert.strictEqual(amazonVisual.brandKey, 'amazon');
  assert.strictEqual(amazonVisual.name, 'Amazon');

  // 2. Swiggy brand match
  const swiggyVisual = resolvePartyVisual('swiggy@icici', 'Swiggy');
  assert.strictEqual(swiggyVisual.kind, 'brand');
  assert.strictEqual(swiggyVisual.brandKey, 'swiggy');

  // 3. Zomato brand match
  const zomatoVisual = resolvePartyVisual('zomato@paytm', 'Zomato');
  assert.strictEqual(zomatoVisual.kind, 'brand');
  assert.strictEqual(zomatoVisual.brandKey, 'zomato');

  // 4. Flipkart brand match
  const flipkartVisual = resolvePartyVisual('flipkart@axis', 'Flipkart');
  assert.strictEqual(flipkartVisual.kind, 'brand');
  assert.strictEqual(flipkartVisual.brandKey, 'flipkart');

  // 5. Uber brand match
  const uberVisual = resolvePartyVisual('uber@hdfcbank', 'Uber');
  assert.strictEqual(uberVisual.kind, 'brand');
  assert.strictEqual(uberVisual.brandKey, 'uber');

  // 6. CRITICAL SAFETY TEST: "Amazon Hardware" with non-Amazon VPA must NOT get the Amazon logo
  const amazonHardwareVisual = resolvePartyVisual('hardware@okaxis', 'Amazon Hardware');
  assert.notStrictEqual(
    amazonHardwareVisual.kind,
    'brand',
    'FAIL: "Amazon Hardware" with non-Amazon VPA got brand visual',
  );
  assert.strictEqual(amazonHardwareVisual.name, 'Amazon Hardware');
  assert.strictEqual(amazonHardwareVisual.initials, 'AH');

  // 7. Bank/PSP badge resolution: Third Wave Coffee with @okhdfcbank
  const thirdWaveVisual = resolvePartyVisual('thirdwave@okhdfcbank', 'Third Wave Coffee');
  assert.strictEqual(thirdWaveVisual.kind, 'badge');
  assert.strictEqual(thirdWaveVisual.badgeKey, 'hdfcbank');
  assert.strictEqual(thirdWaveVisual.initials, 'TW');

  // 8. Bank/PSP badge resolution: Kumar General Store with @ybl (PhonePe)
  const kumarVisual = resolvePartyVisual('kumar@ybl', 'Kumar General Store');
  assert.strictEqual(kumarVisual.kind, 'badge');
  assert.strictEqual(kumarVisual.badgeKey, 'phonepe');
  assert.strictEqual(kumarVisual.initials, 'KG');

  // 9. Tinted initial fallback: unknown handle or personal VPA
  const saravanaVisual = resolvePartyVisual('saravana@unknownhandle', 'Saravana Chemists');
  assert.strictEqual(saravanaVisual.kind, 'tint');
  assert.strictEqual(saravanaVisual.initials, 'S');
  assert.strictEqual(typeof saravanaVisual.tintIndex, 'number');

  // 10. Carry-over (d): testshop@okaxis -> "Testshop", initials "T"
  const testshopName = formatFallbackName('testshop@okaxis');
  assert.strictEqual(testshopName, 'Testshop');
  const testshopInitials = getInitials(testshopName);
  assert.strictEqual(testshopInitials, 'T');

  const testshopVisual = resolvePartyVisual('testshop@okaxis', '');
  assert.strictEqual(testshopVisual.name, 'Testshop');
  assert.strictEqual(testshopVisual.initials, 'T');

  // 11. UPI QR with explicit pn (payee/user name)
  const qrWithName = parseUpiQr('upi://pay?pa=9876543210@slc&pn=Asha%20Raghunathan&am=10');
  assert.ok(qrWithName, 'qrWithName parsed');
  const merchantWithName = resolveMerchantFromUpiQr(qrWithName);
  assert.strictEqual(merchantWithName.name, 'Asha Raghunathan', 'Uses user name from pn');
  assert.strictEqual(merchantWithName.initials, 'AR', 'Initials from user name');

  // 12. UPI QR without pn, phone number VPA: uses number as placeholder
  const qrWithPhone = parseUpiQr('upi://pay?pa=9876543210@slc&am=10');
  assert.ok(qrWithPhone, 'qrWithPhone parsed');
  const merchantWithPhone = resolveMerchantFromUpiQr(qrWithPhone);
  assert.strictEqual(merchantWithPhone.name, '9876543210', 'Uses phone number as placeholder');
  assert.strictEqual(merchantWithPhone.initials, '98', 'Initials for phone number placeholder');

  // 13. Bare UPI ID parsed as QR code
  const bareQr = parseUpiQr('9876543210@slc');
  assert.ok(bareQr, 'bare UPI ID parsed');
  assert.strictEqual(bareQr.upiId, '9876543210@slc');
  const bareMerchant = resolveMerchantFromUpiQr(bareQr);
  assert.strictEqual(bareMerchant.name, '9876543210', 'Bare UPI ID phone number placeholder');

  // 14. extractPhoneNumberFromUpi helper
  assert.strictEqual(extractPhoneNumberFromUpi('9876543210@slc'), '9876543210');
  assert.strictEqual(extractPhoneNumberFromUpi('+919876543210@paytm'), '9876543210');
  assert.strictEqual(extractPhoneNumberFromUpi('919876543210@axl'), '9876543210');
  assert.strictEqual(extractPhoneNumberFromUpi('john_doe@axis'), null);

  // 15. Slice personal QR writes the literal payee name "null": never show it
  const sliceQr = parseUpiQr('upi://pay?pa=9876543210@slc&am=&pn=null&mc=0000&mode=02&purpose=00');
  assert.ok(sliceQr, 'Slice QR parsed');
  assert.strictEqual(sliceQr.merchantName, undefined, '"null" is not a name');
  assert.strictEqual(resolveMerchantFromUpiQr(sliceQr).name, '9876543210', 'falls back to the phone number');
  assert.strictEqual(parseUpiQr('upi://pay?pa=a@okaxis&pn=Undefined')?.merchantName, undefined);

  // 16. Google Pay personal QR (tez:// protocol)
  const gpayPersonal = parseUpiQr('tez://upi/pay?pa=aditya@okhdfcbank&pn=Aditya%20Raj&mc=0000&mode=02');
  assert.ok(gpayPersonal, 'GPay personal QR parsed');
  assert.strictEqual(gpayPersonal.upiId, 'aditya@okhdfcbank');
  assert.strictEqual(gpayPersonal.merchantName, 'Aditya Raj');
  const gpayInfo = resolveMerchantFromUpiQr(gpayPersonal);
  assert.strictEqual(gpayInfo.name, 'Aditya Raj');
  assert.strictEqual(gpayInfo.category, 'Personal / P2P');

  // 17. PhonePe personal QR (phonepe:// protocol)
  const phonepePersonal = parseUpiQr('phonepe://pay?pa=9876543210@ybl&pn=Ramesh%20Kumar');
  assert.ok(phonepePersonal, 'PhonePe personal QR parsed');
  assert.strictEqual(phonepePersonal.upiId, '9876543210@ybl');
  assert.strictEqual(phonepePersonal.merchantName, 'Ramesh Kumar');
  const phonepeInfo = resolveMerchantFromUpiQr(phonepePersonal);
  assert.strictEqual(phonepeInfo.name, 'Ramesh Kumar');

  // 18. BharatQR / EMVCo format
  // Tag 26 length 32: subtag 00 (len 10: A000000524) + subtag 01 (len 14: 9876543210@slc)
  const emvcoQr = parseUpiQr('00020101021126320010A00000052401149876543210@slc5204000053033565802IN5916Asha Raghunathan6304ABCD');
  assert.ok(emvcoQr, 'EMVCo BharatQR parsed');
  assert.strictEqual(emvcoQr.upiId, '9876543210@slc');
  assert.strictEqual(emvcoQr.merchantName, 'Asha Raghunathan');
  const emvcoInfo = resolveMerchantFromUpiQr(emvcoQr);
  assert.strictEqual(emvcoInfo.name, 'Asha Raghunathan');
  assert.strictEqual(emvcoInfo.initials, 'AR');

  console.log('✓ All 18 brand matching, UPI QR name extraction, personal QR and phone placeholder tests passed successfully!');
}

runTests();
