export type PaymentRequestMessage = {
  payerContact: string | null;
  merchantName: string;
  merchantUpi?: string;
  amountInr: number;
  upiLink: string;
  paymentId: string;
};

/** SENT = a real provider accepted it. SIMULATED = demo provider: nothing left the server. */
export type MessageResult = { status: 'SENT' | 'SIMULATED'; providerMessageId?: string; body: string };

export interface MessagingProvider {
  readonly name: string;
  sendPaymentRequest(input: PaymentRequestMessage): Promise<MessageResult>;
}
import { buildPaymentMessage } from './paymentMessageBuilder.js';

export class MessagingError extends Error {}

export function composeMessage(m: PaymentRequestMessage) {
  return buildPaymentMessage(m);
}
export { buildPaymentMessage };
