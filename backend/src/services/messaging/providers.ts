import { env } from '../../config/env.js';
import { log } from '../../utils/logger.js';
import { telegramService } from './telegramService.js';
import { MessagingError, composeMessage, type MessageResult, type MessagingProvider, type PaymentRequestMessage } from './types.js';

/** Nothing is delivered. The link is stored and shown in the app's DEMO panel instead. */
export class DemoMessagingProvider implements MessagingProvider {
  readonly name = 'demo';
  async sendPaymentRequest(input: PaymentRequestMessage): Promise<MessageResult> {
    const body = composeMessage(input);
    const recipient = input.payerContact ?? 'payer';
    log.info('MESSAGE', `Backend payment request dispatched for ${input.paymentId} to ${recipient}:\n${body}`);
    return { status: 'SIMULATED', body };
  }
}

/** WhatsApp Cloud API (Meta). Text message to the payer's number. */
export class WhatsAppProvider implements MessagingProvider {
  readonly name = 'whatsapp';
  constructor(
    private readonly url: string,
    private readonly token: string,
  ) {}

  async sendPaymentRequest(input: PaymentRequestMessage): Promise<MessageResult> {
    if (!input.payerContact) throw new MessagingError('No payer contact for this payment');
    const body = composeMessage(input);
    const res = await fetch(`${this.url.replace(/\/$/, '')}/messages`, {
      method: 'POST',
      headers: { authorization: `Bearer ${this.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: input.payerContact.replace(/^\+/, ''),
        type: 'text',
        text: { preview_url: false, body },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new MessagingError(`WhatsApp API HTTP ${res.status}`);
    const json = (await res.json()) as { messages?: { id: string }[] };
    return { status: 'SENT', providerMessageId: json.messages?.[0]?.id, body };
  }
}

/** Placeholder until an SMS vendor (e.g. MSG91, Twilio) is chosen; fails honestly. */
export class SmsProvider implements MessagingProvider {
  readonly name = 'sms';
  async sendPaymentRequest(): Promise<MessageResult> {
    throw new MessagingError(`SMS provider "${env.SMS_PROVIDER ?? 'none'}" is not implemented yet`);
  }
}

/** Telegram bot notifications to registered subscribers. */
export class TelegramProvider implements MessagingProvider {
  readonly name = 'telegram';
  async sendPaymentRequest(input: PaymentRequestMessage): Promise<MessageResult> {
    return telegramService.sendPaymentRequest(input);
  }
}

export function createMessagingProvider(): MessagingProvider {
  switch (env.MESSAGING_PROVIDER) {
    case 'telegram':
      return new TelegramProvider();
    case 'whatsapp':
      if (!env.WHATSAPP_API_URL || !env.WHATSAPP_API_TOKEN) {
        log.warn('MESSAGE', 'WhatsApp selected but not configured; using demo provider');
        return new DemoMessagingProvider();
      }
      return new WhatsAppProvider(env.WHATSAPP_API_URL, env.WHATSAPP_API_TOKEN);
    case 'sms':
      return new SmsProvider();
    default:
      return new DemoMessagingProvider();
  }
}

export const messaging = createMessagingProvider();
