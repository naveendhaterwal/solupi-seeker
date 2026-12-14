/**
 * Best readable name for a scanned UPI payee, using only what the QR itself carries.
 *
 * Order (first usable wins):
 *  1. `pn` (UPI link) or tag 59 (BharatQR): the name the payee's app printed into the QR.
 *  2. BharatQR tag 64 sub-tag 01: the same name in a local language, when 59 is empty.
 *  3. A UPI ID that reads like a name (`super.mart@okaxis` → "Super Mart").
 *  4. A phone-number UPI ID: the number itself.
 *  5. A machine UPI ID (`paytmqr2810…@paytm`, `Q123…@ybl`): "<App> merchant".
 *
 * There is no free public API that returns the bank-registered name for a UPI ID: that lookup
 * ("validate VPA") is only open to licensed payment providers (Razorpay, Cashfree…) behind KYC.
 * So the name is never shown as verified.
 */

export type NameSource = 'qr' | 'upi-id' | 'phone' | 'app';

/** Placeholder names apps write into QRs when the real one is missing. */
const JUNK = /^(null|undefined|none|nil|n\/?a|-+|\.+|0+|upi|merchant|shop|store|customer|user|test|name|payee|(phone ?pe|paytm|bharat ?pe|g ?pay|google ?pay|amazon ?pay|cred|mobikwik|freecharge|upi) ?(merchant|business|user)?)$/i;

/** Readable app name per UPI handle, for machine-generated merchant IDs. */
const HANDLE_APP: Record<string, string> = {
  ybl: 'PhonePe', ibl: 'PhonePe', axl: 'PhonePe',
  paytm: 'Paytm', ptaxis: 'Paytm', pthdfc: 'Paytm', ptsbi: 'Paytm', ptyes: 'Paytm',
  okaxis: 'Google Pay', okhdfcbank: 'Google Pay', oksbi: 'Google Pay', okicici: 'Google Pay', okbizaxis: 'Google Pay',
  apl: 'Amazon Pay', yapl: 'Amazon Pay', rapl: 'Amazon Pay',
  axisb: 'CRED', slc: 'slice', jupiteraxis: 'Jupiter', fam: 'FamPay', ikwik: 'MobiKwik', freecharge: 'Freecharge',
  upi: 'BHIM', kotak: 'Kotak', icici: 'ICICI', hdfcbank: 'HDFC', sbi: 'SBI', axisbank: 'Axis', yesbank: 'YES Bank',
};

/** Title-cases names written in all caps ("RAMESH KUMAR" → "Ramesh Kumar"); leaves mixed case alone. */
function tidyCase(name: string): string {
  if (name !== name.toUpperCase() || !/[A-Z]{3}/.test(name)) return name;
  return name.toLowerCase().replace(/(^|[\s.&'-])([a-z])/g, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

/** A QR name if it is a real one, else undefined. */
export function cleanPayeeName(raw: string | undefined, upiId?: string): string | undefined {
  if (!raw) return undefined;
  const name = raw.trim().replace(/^["']+|["']+$/g, '').replace(/\s+/g, ' ').trim();
  if (name.length < 2 || JUNK.test(name)) return undefined;
  if (name.includes('@')) return undefined; // the UPI ID repeated as the name
  if (upiId && name.toLowerCase() === upiId.split('@')[0]?.toLowerCase()) return undefined;
  if (/^[\d\s+-]+$/.test(name)) return undefined; // a number, not a name
  return tidyCase(name);
}

/** True when the UPI ID's user part is an app-generated code rather than a name. */
function isMachineId(user: string): boolean {
  const digits = (user.match(/\d/g) ?? []).length;
  return (
    /^(paytmqr|paytm-|q\d|bharatpe|gpay-|mab\.|stq|bhqr|yespay|pos\.|vyapar|ezetap|pinelabs|razorpay|rzp|cf\.|sbipay|hdfcmer)/i.test(user) ||
    digits >= 5 ||
    user.length > 24
  );
}

function phoneFrom(user: string): string | undefined {
  const d = user.replace(/\D/g, '');
  if (d.length === 10 && /^[6-9]/.test(d) && d.length === user.length) return d;
  if (d.length === 12 && d.startsWith('91') && /^\+?\d+$/.test(user)) return d.slice(2);
  return undefined;
}

/** The display name and where it came from. */
export function payeeDisplayName(upiId: string, qrName?: string, altName?: string): { name: string; source: NameSource } {
  const fromQr = cleanPayeeName(qrName, upiId) ?? cleanPayeeName(altName, upiId);
  if (fromQr) return { name: fromQr, source: 'qr' };

  const [user = '', handle = ''] = upiId.toLowerCase().split('@');
  const phone = phoneFrom(user);
  if (phone) return { name: phone, source: 'phone' };

  if (!isMachineId(user)) {
    const words = user.replace(/[._-]+/g, ' ').replace(/\d+/g, ' ').trim().split(/\s+/).filter((w) => w.length > 1);
    if (words.length > 0) {
      return { name: words.map((w) => w[0].toUpperCase() + w.slice(1)).join(' '), source: 'upi-id' };
    }
  }

  const app = HANDLE_APP[handle];
  return { name: app ? `${app} merchant` : 'UPI merchant', source: 'app' };
}
