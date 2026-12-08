/** NPCI VPA shape: handle@psp */
const VPA = /^[a-z0-9._-]{2,256}@[a-z][a-z0-9.-]{1,64}$/i;
const MAX_INR = 100_000;

export type UpiPaymentDetails = {
  payeeVpa: string;
  payeeName: string;
  amountInr: number;
  /** Our payment ID; shows in the payer's UPI app and the merchant's statement. */
  reference: string;
};

export class UpiValidationError extends Error {}

export function validatePaymentDetails(d: UpiPaymentDetails): void {
  if (!VPA.test(d.payeeVpa)) throw new UpiValidationError(`Invalid payee UPI ID: ${d.payeeVpa}`);
  if (!d.payeeName.trim()) throw new UpiValidationError('Payee name is required');
  if (!(d.amountInr > 0) || d.amountInr > MAX_INR) throw new UpiValidationError(`Amount out of range: ${d.amountInr}`);
  if (Math.round(d.amountInr * 100) !== Math.round(d.amountInr * 100 * 1e6) / 1e6) throw new UpiValidationError('Amount has more than 2 decimals');
  if (!/^[A-Za-z0-9-]{1,35}$/.test(d.reference)) throw new UpiValidationError('Invalid reference');
}

/**
 * NPCI UPI deep link (the "UPI intent"): any UPI app (PhonePe, GPay, Paytm…)
 * opens it with the payee and amount pre-filled; the payer still approves with their PIN.
 *   upi://pay?pa=merchant@upi&pn=SolUPI%20Cafe&am=1000.00&cu=INR&tn=SolUPI%20SP-…&tr=SP-…
 */
export function generatePaymentLink(d: UpiPaymentDetails): string {
  validatePaymentDetails(d);
  // Names are shown in the payer's app: keep them plain.
  const name = d.payeeName.replace(/[^\p{L}\p{N} .&'-]/gu, '').trim().slice(0, 50);
  const params: [string, string][] = [
    ['pa', d.payeeVpa.toLowerCase()],
    ['pn', name],
    ['am', d.amountInr.toFixed(2)],
    ['cu', 'INR'],
    ['tn', `SolUPI ${d.reference}`],
    ['tr', d.reference],
  ];
  return 'upi://pay?' + params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
}
