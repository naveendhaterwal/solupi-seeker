export type PaymentMessageInput = {
  merchantName: string;
  amountInr: number;
  upiLink: string;
  paymentId: string;
};

/**
 * Centralized builder for SolUPI payment request messages.
 * Formats clean, standardized notification copy for WhatsApp / Messaging providers.
 */
export function buildPaymentMessage(input: PaymentMessageInput): string {
  const amountFormatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 2,
    minimumFractionDigits: input.amountInr % 1 !== 0 ? 2 : 0,
  }).format(input.amountInr);

  return [
    'SolUPI payment request',
    '',
    `Merchant: ${input.merchantName}`,
    `Amount: ₹${amountFormatted}`,
    '',
    'Tap below to complete the UPI payment:',
    '',
    `Pay ₹${amountFormatted}: ${input.upiLink}`,
    '',
    'Powered by SolUPI',
  ].join('\n');
}
