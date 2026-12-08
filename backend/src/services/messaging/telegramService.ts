import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { env } from '../../config/env.js';
import { log } from '../../utils/logger.js';
import { extractTextFromImage } from '../ocr/ocrService.js';
import { getPayment } from '../payment/paymentService.js';
import type { MessageResult, PaymentRequestMessage } from './types.js';

type Subscriber = {
  chatId: number | string;
  username?: string;
  firstName?: string;
  subscribedAt: string;
};

const SUBSCRIBERS_FILE = join(process.cwd(), '.telegram_subscribers.json');

export type OperatorConfirmHandler = (
  paymentId: string,
  input: {
    utr: string;
    proofFileId?: string;
    approverChatId?: string | number;
    ocrAmountMatched?: boolean;
  },
) => Promise<unknown>;

export type OperatorRejectHandler = (
  paymentId: string,
  reason?: string,
  approverChatId?: string | number,
) => Promise<unknown>;

export type ApprovalHandler = (paymentId: string, customReference?: string) => Promise<unknown>;

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function checkAmountInText(text: string, amountInr: number): boolean {
  if (!text) return false;
  const numStr = amountInr.toString();
  const fixedStr = amountInr.toFixed(2);
  const intStr = Math.floor(amountInr).toString();
  const patterns = [
    new RegExp(`(?:₹|rs\\.?|inr)?\\s*${fixedStr.replace('.', '\\.')}\\b`, 'i'),
    new RegExp(`(?:₹|rs\\.?|inr)?\\s*${numStr.replace('.', '\\.')}\\b`, 'i'),
    new RegExp(`(?:₹|rs\\.?|inr)?\\s*${intStr}\\b`, 'i'),
  ];
  return patterns.some((p) => p.test(text));
}

export function checkPayeeInText(text: string, payeeVpa: string, payeeName?: string): boolean {
  if (!text) return false;
  const lower = text.toLowerCase();
  const vpaClean = payeeVpa.toLowerCase().trim();
  const nameClean = payeeName?.toLowerCase().trim();
  const vpaParts = vpaClean.split('@')[0] ?? '';
  if (vpaClean && lower.includes(vpaClean)) return true;
  if (vpaParts.length >= 4 && lower.includes(vpaParts)) return true;
  if (nameClean && nameClean.length >= 3 && lower.includes(nameClean)) return true;
  return false;
}

export class TelegramService {
  private subscribers = new Map<string, Subscriber>();
  private polling = false;
  private abortController: AbortController | null = null;
  private approvalHandler: ApprovalHandler | null = null;
  private operatorConfirmHandler: OperatorConfirmHandler | null = null;
  private operatorRejectHandler: OperatorRejectHandler | null = null;
  private lastUpdateId = 0;
  private awaitingTxIdForChat = new Map<string, string>(); // chatId -> paymentId
  private awaitingProofForChat = new Map<string, string>(); // chatId -> paymentId
  private proofByPayment = new Map<string, { fileId: string; ocrAmountMatched?: boolean }>();

  constructor() {
    this.loadSubscribers();
    if (env.TELEGRAM_CHAT_ID) {
      this.addSubscriber({
        chatId: env.TELEGRAM_CHAT_ID,
        username: 'config_default',
        subscribedAt: new Date().toISOString(),
      });
    }
    // Approvers come from env, so they get payment cards even when the subscribers file is gone (a fresh host disk after a redeploy).
    for (const chatId of env.telegramApproverIds) {
      if (!this.subscribers.has(chatId)) this.addSubscriber({ chatId, username: 'config_approver', subscribedAt: new Date().toISOString() });
    }
  }

  private loadSubscribers() {
    try {
      if (existsSync(SUBSCRIBERS_FILE)) {
        const raw = readFileSync(SUBSCRIBERS_FILE, 'utf8');
        const list = JSON.parse(raw) as Subscriber[];
        for (const s of list) {
          this.subscribers.set(String(s.chatId), s);
        }
      }
    } catch (err) {
      log.warn('MESSAGE', `Couldn't load telegram subscribers: ${(err as Error).message}`);
    }
  }

  private saveSubscribers() {
    try {
      const list = Array.from(this.subscribers.values());
      writeFileSync(SUBSCRIBERS_FILE, JSON.stringify(list, null, 2), 'utf8');
    } catch (err) {
      log.warn('MESSAGE', `Couldn't save telegram subscribers: ${(err as Error).message}`);
    }
  }

  addSubscriber(sub: Subscriber) {
    this.subscribers.set(String(sub.chatId), sub);
    this.saveSubscribers();
    log.info('MESSAGE', `Telegram subscriber registered: @${sub.username ?? sub.firstName ?? sub.chatId} (${sub.chatId})`);
  }

  removeSubscriber(chatId: string | number) {
    this.subscribers.delete(String(chatId));
    this.saveSubscribers();
  }

  getSubscribers(): Subscriber[] {
    return Array.from(this.subscribers.values());
  }

  isApprover(chatId: number | string): boolean {
    const idStr = String(chatId);
    return env.telegramApproverIds.includes(idStr);
  }

  setApprovalHandler(handler: ApprovalHandler) {
    this.approvalHandler = handler;
    this.operatorConfirmHandler = (paymentId, data) => handler(paymentId, data.utr);
  }

  setOperatorHandlers(confirm: OperatorConfirmHandler, reject?: OperatorRejectHandler) {
    this.operatorConfirmHandler = confirm;
    if (reject) this.operatorRejectHandler = reject;
  }

  private get token(): string | undefined {
    return env.TELEGRAM_BOT_TOKEN;
  }

  async sendMessage(chatId: number | string, text: string, replyMarkup?: unknown) {
    if (!this.token) return null;
    const url = `https://api.telegram.org/bot${this.token}/sendMessage`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        reply_markup: replyMarkup,
      }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Telegram sendMessage failed (HTTP ${res.status}): ${errText}`);
    }
    return (await res.json()) as { ok: boolean; result: { message_id: number } };
  }

  async answerCallback(callbackQueryId: string, text: string) {
    if (!this.token) return;
    const url = `https://api.telegram.org/bot${this.token}/answerCallbackQuery`;
    await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ callback_query_id: callbackQueryId, text }),
      signal: AbortSignal.timeout(5_000),
    }).catch(() => {});
  }

  async sendPaymentRequest(input: PaymentRequestMessage): Promise<MessageResult> {
    const amountFormatted = new Intl.NumberFormat('en-IN', {
      maximumFractionDigits: 2,
      minimumFractionDigits: input.amountInr % 1 !== 0 ? 2 : 0,
    }).format(input.amountInr);

    const paMatch = input.upiLink.match(/[?&]pa=([^&]+)/);
    const merchantVpa = input.merchantUpi || (paMatch ? decodeURIComponent(paMatch[1]!) : input.merchantName);

    const payeeSection = env.UPI_SETTLEMENT_VPA
      ? `<b>🎯 Pay to:</b> <code>${escapeHtml(env.UPI_SETTLEMENT_VPA)}</code> (test override; the user scanned <code>${escapeHtml(merchantVpa)}</code>)`
      : `<b>🎯 Pay to:</b> <code>${escapeHtml(merchantVpa)}</code> (${escapeHtml(input.merchantName)})`;

    const text = [
      '<b>⚡️ SolUPI Payment Request</b>',
      '',
      `<b>🏬 Merchant:</b> ${escapeHtml(input.merchantName)}`,
      payeeSection,
      `<b>💰 Amount:</b> ₹${amountFormatted}`,
      `<b>🆔 Payment ID:</b> <code>${escapeHtml(input.paymentId)}</code>`,
      '',
      '📲 <b>UPI Payment Link:</b>',
      `<code>${escapeHtml(input.upiLink)}</code>`,
      '',
      '👉 <b>To settle this payment:</b>',
      '1. Pay the amount via your UPI app to the address above.',
      '2. Tap <b>📸 Attach payment screenshot</b> below or reply directly to this message with your screenshot.',
    ].filter(Boolean).join('\n');

    const replyMarkup = {
      inline_keyboard: [
        [
          { text: '📸 Attach payment screenshot', callback_data: `proof:${input.paymentId}` },
          { text: "❌ Can't pay", callback_data: `reject:${input.paymentId}` },
        ],
      ],
    };

    // Cards carry the payee, amount and pay link: only approvers may see them, not every /start subscriber.
    const subs = this.getSubscribers().filter((s) => this.isApprover(s.chatId));
    let sentCount = 0;
    let firstMessageId: string | undefined;

    if (!this.token) {
      log.warn('MESSAGE', `Telegram bot token not configured; message simulated for ${input.paymentId}`);
      return { status: 'SIMULATED', body: text };
    }

    if (subs.length === 0) {
      log.warn(
        'MESSAGE',
        `No approver is subscribed: set TELEGRAM_APPROVER_IDS and have the approver send /start to @solupibot.`,
      );
    }

    for (const sub of subs) {
      try {
        const res = await this.sendMessage(sub.chatId, text, replyMarkup);
        if (res?.result?.message_id) {
          sentCount++;
          firstMessageId ??= String(res.result.message_id);
        }
      } catch (err) {
        log.warn('MESSAGE', `Failed to send Telegram message to ${sub.chatId}: ${(err as Error).message}`);
      }
    }

    if (sentCount > 0) {
      log.info('MESSAGE', `Payment request ${input.paymentId} delivered to ${sentCount} Telegram subscriber(s)`);
      return { status: 'SENT', providerMessageId: firstMessageId, body: text };
    }

    return { status: 'SIMULATED', body: text };
  }

  startPolling(handlers?: { confirm?: OperatorConfirmHandler; reject?: OperatorRejectHandler } | ApprovalHandler) {
    if (!this.token || this.polling) return;
    if (typeof handlers === 'function') {
      this.setApprovalHandler(handlers);
    } else if (handlers) {
      if (handlers.confirm) this.operatorConfirmHandler = handlers.confirm;
      if (handlers.reject) this.operatorRejectHandler = handlers.reject;
    }

    this.polling = true;
    this.abortController = new AbortController();
    log.info('MESSAGE', 'Starting Telegram bot polling for @solupibot...');

    this.pollLoop().catch((err) => {
      log.error('MESSAGE', `Telegram polling loop error: ${(err as Error).message}`);
    });
  }

  stopPolling() {
    this.polling = false;
    this.abortController?.abort();
    this.abortController = null;
  }

  private async pollLoop() {
    while (this.polling) {
      try {
        const url = `https://api.telegram.org/bot${this.token}/getUpdates?offset=${this.lastUpdateId + 1}&timeout=20`;
        const res = await fetch(url, {
          signal: this.abortController?.signal,
        });

        if (!res.ok) {
          await new Promise((r) => setTimeout(r, 4000));
          continue;
        }

        const data = (await res.json()) as {
          ok: boolean;
          result: Array<{
            update_id: number;
            message?: {
              message_id: number;
              chat: { id: number | string; username?: string; first_name?: string };
              text?: string;
              caption?: string;
              photo?: Array<{ file_id: string; file_unique_id: string; width: number; height: number; file_size?: number }>;
              document?: { file_id: string; file_name?: string; mime_type?: string; file_size?: number };
              reply_to_message?: { message_id: number; text?: string; caption?: string };
            };
            callback_query?: {
              id: string;
              data?: string;
              message?: { chat: { id: number | string }; message_id: number };
            };
          }>;
        };

        if (data.ok && Array.isArray(data.result)) {
          for (const u of data.result) {
            this.lastUpdateId = Math.max(this.lastUpdateId, u.update_id);

            // Handle incoming photos or image documents
            if (u.message?.photo && u.message.photo.length > 0) {
              const photo = u.message.photo[u.message.photo.length - 1]!;
              await this.handlePhoto(u.message, photo.file_id);
            } else if (u.message?.document?.mime_type?.startsWith('image/')) {
              await this.handlePhoto(u.message, u.message.document.file_id);
            } else if (u.message?.text) {
              await this.handleMessage(u.message);
            }

            // Handle button tap callback
            if (u.callback_query) {
              await this.handleCallback(u.callback_query);
            }
          }
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') break;
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  }

  async handlePhoto(
    msg: {
      message_id: number;
      chat: { id: number | string; username?: string; first_name?: string };
      caption?: string;
      reply_to_message?: { message_id: number; text?: string; caption?: string };
    },
    fileId: string,
  ) {
    const chatId = msg.chat.id;
    const chatIdStr = String(chatId);

    // 1. Approver authorization check
    if (!this.isApprover(chatId)) {
      await this.sendMessage(chatId, '⛔️ <b>Not authorised</b>\nYou are not in the list of authorized SolUPI approvers.');
      return;
    }

    // 2. Identify target paymentId (from reply_to_message OR awaitingProofForChat)
    let paymentId: string | undefined;

    if (msg.reply_to_message?.text || msg.reply_to_message?.caption) {
      const replyText = msg.reply_to_message.text || msg.reply_to_message.caption || '';
      const match = replyText.match(/SP-[A-Za-z0-9_-]+/);
      if (match) {
        paymentId = match[0];
      }
    }

    if (!paymentId && this.awaitingProofForChat.has(chatIdStr)) {
      paymentId = this.awaitingProofForChat.get(chatIdStr);
    }

    // NEVER fall back to lastPaymentIdForChat!
    if (!paymentId) {
      await this.sendMessage(
        chatId,
        '⚠️ Please tap <b>📸 Attach payment screenshot</b> on the payment card first, or reply directly to the payment message with your screenshot.',
      );
      return;
    }

    await this.sendMessage(chatId, `🔍 <i>Scanning UPI receipt screenshot for payment <code>${escapeHtml(paymentId)}</code>...</i>`);

    try {
      const getFileRes = await fetch(`https://api.telegram.org/bot${this.token}/getFile?file_id=${fileId}`);
      if (!getFileRes.ok) throw new Error(`Failed to fetch file info from Telegram`);
      const fileInfo = (await getFileRes.json()) as { ok: boolean; result?: { file_path: string } };
      const filePath = fileInfo.result?.file_path;
      if (!filePath) throw new Error('Telegram did not return a valid file path');

      const downloadRes = await fetch(`https://api.telegram.org/file/bot${this.token}/${filePath}`);
      if (!downloadRes.ok) throw new Error(`Failed to download image from Telegram`);
      const buffer = Buffer.from(await downloadRes.arrayBuffer());

      const { rawText, detectedTxId } = await extractTextFromImage(buffer);
      await this.processScreenshotResult(chatId, paymentId, fileId, rawText, detectedTxId);
    } catch (err) {
      log.warn('MESSAGE', `Failed to process image from Telegram: ${(err as Error).message}`);
      await this.sendMessage(
        chatId,
        `⚠️ Failed to process image: ${(err as Error).message}. You can enter the 12-digit UTR manually using <code>/approve ${escapeHtml(paymentId)} &lt;utr&gt;</code>.`,
      );
    }
  }

  async processScreenshotResult(
    chatId: number | string,
    paymentId: string,
    fileId: string,
    rawText: string,
    detectedTxId: string | null,
  ) {
    let payment: any = null;
    try {
      payment = await getPayment(paymentId);
    } catch {}

    const amountInr = payment ? Number(payment.inrAmount) : null;
    const ocrAmountMatched = amountInr ? checkAmountInText(rawText, amountInr) : false;
    const payeeMatched = payment ? checkPayeeInText(rawText, payment.merchantUpi, payment.merchantName) : false;

    this.proofByPayment.set(paymentId, { fileId, ocrAmountMatched });

    const is12DigitUtr = detectedTxId && /^\d{12}$/.test(detectedTxId);

    const lines = [
      `📸 <b>Receipt Scanned for <code>${escapeHtml(paymentId)}</code></b>`,
      '',
      is12DigitUtr
        ? `🧾 <b>Detected UTR:</b> <code>${escapeHtml(detectedTxId)}</code>`
        : '⚠️ <b>No 12-digit UTR detected automatically.</b>',
      amountInr !== null
        ? ocrAmountMatched
          ? `✅ Amount ₹${amountInr} found`
          : `⚠️ Amount ₹${amountInr} not found in text`
        : '',
      payment
        ? payeeMatched
          ? `✅ Payee verified`
          : `⚠️ Payee not detected in text`
        : '',
    ].filter(Boolean).join('\n');

    let replyMarkup: { inline_keyboard: Array<Array<{ text: string; callback_data: string }>> };

    if (is12DigitUtr) {
      replyMarkup = {
        inline_keyboard: [
          [{ text: `✅ Approve with UTR ${detectedTxId}`, callback_data: `ok:${paymentId}:${detectedTxId}` }],
          [
            { text: '✏️ Type UTR', callback_data: `enter_tx:${paymentId}` },
            { text: 'Cancel', callback_data: `cancel:${paymentId}` },
          ],
        ],
      };
    } else {
      replyMarkup = {
        inline_keyboard: [
          [
            { text: '✏️ Type UTR', callback_data: `enter_tx:${paymentId}` },
            { text: 'Cancel', callback_data: `cancel:${paymentId}` },
          ],
        ],
      };
    }

    await this.sendMessage(chatId, lines, replyMarkup);
  }

  async handleCallback(cb: {
    id: string;
    data?: string;
    message?: { chat: { id: number | string }; message_id: number };
  }) {
    const data = cb.data ?? '';
    const chatId = cb.message?.chat?.id;
    if (!chatId) return;
    const chatIdStr = String(chatId);

    // 1. Authorization check: non-approvers get "Not authorised" and no state change
    if (!this.isApprover(chatId)) {
      await this.answerCallback(cb.id, 'Not authorised');
      return;
    }

    // 2. Attach payment screenshot
    if (data.startsWith('proof:')) {
      const paymentId = data.slice(6);
      this.awaitingProofForChat.set(chatIdStr, paymentId);
      await this.answerCallback(cb.id, 'Please send screenshot');
      await this.sendMessage(
        chatId,
        `📸 <b>Attach Payment Screenshot</b>\n\nPlease send or upload the UPI payment screenshot for payment <code>${escapeHtml(paymentId)}</code>:`,
      );
      return;
    }

    // 3. Reject ("Can't pay")
    if (data.startsWith('reject:')) {
      const paymentId = data.slice(7);
      log.info('MESSAGE', `Telegram operator rejected ${paymentId} by ${chatId}`);
      if (this.operatorRejectHandler) {
        try {
          await this.operatorRejectHandler(paymentId, "Operator couldn't complete the UPI payment", chatIdStr);
          await this.answerCallback(cb.id, 'Payment rejected');
          await this.sendMessage(
            chatId,
            `❌ <b>Payment <code>${escapeHtml(paymentId)}</code> Rejected</b>\nMarked as failed. The app will show the failed state.`,
          );
        } catch (err) {
          log.warn('MESSAGE', `Operator reject error for ${paymentId}: ${(err as Error).message}`);
          await this.answerCallback(cb.id, `Reject failed: ${(err as Error).message}`);
        }
      }
      return;
    }

    // 4. Approve with UTR: ok:<id>:<utr>
    if (data.startsWith('ok:')) {
      const parts = data.slice(3).split(':');
      const paymentId = parts[0]!;
      const utr = parts[1] ?? '';
      log.info('MESSAGE', `Telegram operator approve tapped for ${paymentId} with UTR ${utr}`);

      const proof = this.proofByPayment.get(paymentId);
      if (this.operatorConfirmHandler) {
        try {
          await this.operatorConfirmHandler(paymentId, {
            utr,
            proofFileId: proof?.fileId,
            approverChatId: chatIdStr,
            ocrAmountMatched: proof?.ocrAmountMatched,
          });
          this.awaitingProofForChat.delete(chatIdStr);
          this.awaitingTxIdForChat.delete(chatIdStr);
          await this.answerCallback(cb.id, 'Payment approved!');
          await this.sendMessage(
            chatId,
            `✅ <b>Payment <code>${escapeHtml(paymentId)}</code> Approved!</b>\n🧾 <b>UTR:</b> <code>${escapeHtml(utr)}</code>\nConfirmed by operator with payment screenshot.`,
          );
        } catch (err) {
          const msg = (err as Error).message;
          const isAlreadyApproved = (err as { code?: string })?.code === 'ALREADY_APPROVED' || /already approved/i.test(msg);
          if (isAlreadyApproved) {
            await this.answerCallback(cb.id, 'already approved');
            await this.sendMessage(chatId, `ℹ️ Payment <code>${escapeHtml(paymentId)}</code> was already approved.`);
          } else {
            log.warn('MESSAGE', `Operator approval error for ${paymentId}: ${msg}`);
            await this.answerCallback(cb.id, `Approval failed: ${msg}`);
            await this.sendMessage(chatId, `⚠️ Approval failed: ${escapeHtml(msg)}`);
          }
        }
      }
      return;
    }

    // 5. Enter Tx ID / UTR manually: enter_tx:<id>
    if (data.startsWith('enter_tx:')) {
      const paymentId = data.slice(9);
      this.awaitingTxIdForChat.set(chatIdStr, paymentId);
      await this.answerCallback(cb.id, 'Please enter the 12-digit UTR');
      await this.sendMessage(
        chatId,
        `✏️ <b>Enter UPI UTR:</b>\n\nPlease type or paste the 12-digit UPI UTR for payment <code>${escapeHtml(paymentId)}</code> (e.g. <code>412389123456</code>):`,
      );
      return;
    }

    // 6. Cancel
    if (data.startsWith('cancel:')) {
      const paymentId = data.slice(7);
      this.awaitingProofForChat.delete(chatIdStr);
      this.awaitingTxIdForChat.delete(chatIdStr);
      await this.answerCallback(cb.id, 'Cancelled');
      await this.sendMessage(chatId, `Proof attachment for payment <code>${escapeHtml(paymentId)}</code> cancelled.`);
      return;
    }
  }

  async handleMessage(msg: {
    message_id: number;
    chat: { id: number | string; username?: string; first_name?: string };
    text?: string;
  }) {
    const text = msg.text?.trim() ?? '';
    const chatId = msg.chat.id;
    const chatIdStr = String(chatId);

    if (text.startsWith('/stop') || text.startsWith('/unsubscribe')) {
      this.removeSubscriber(chatId);
      this.awaitingTxIdForChat.delete(chatIdStr);
      this.awaitingProofForChat.delete(chatIdStr);
      await this.sendMessage(chatId, '🔕 You have unsubscribed from SolUPI notifications.');
      return;
    }

    if (text.startsWith('/status')) {
      const isSubbed = this.subscribers.has(chatIdStr);
      const isAppr = this.isApprover(chatId);
      await this.sendMessage(
        chatId,
        `Subscription: ${isSubbed ? '✅ Subscribed' : '❌ Not subscribed'}\nApprover status: ${isAppr ? '✅ Authorized Approver' : '❌ Not authorized to approve'}`,
      );
      return;
    }

    if (text.startsWith('/start')) {
      const isAppr = this.isApprover(chatId);
      this.addSubscriber({
        chatId,
        username: msg.chat.username,
        firstName: msg.chat.first_name,
        subscribedAt: new Date().toISOString(),
      });
      if (isAppr) {
        await this.sendMessage(
          chatId,
          `🔔 <b>SolUPI Approver Active!</b>\n\nWelcome, ${escapeHtml(msg.chat.first_name ?? 'there')}! You are authorized to settle payments.`,
        );
      } else {
        await this.sendMessage(
          chatId,
          `🔔 <b>SolUPI Notifications</b>\n\nWelcome! You will receive payment alerts, but you are not authorized to approve payments.`,
        );
      }
      return;
    }

    // All actions below require authorized approver
    if (!this.isApprover(chatId)) {
      await this.sendMessage(chatId, '⛔️ <b>Not authorised</b>\nYou are not in the list of authorized SolUPI approvers.');
      return;
    }

    if (text.startsWith('/help')) {
      const help = [
        'ℹ️ <b>SolUPI Operator Bot Commands:</b>',
        '',
        '• <code>/approve &lt;payment_id&gt; &lt;12-digit-utr&gt;</code> - Manually approve payment',
        '• <code>/reject &lt;payment_id&gt; [reason]</code> - Reject payment',
        '• <code>/status</code> - Check subscription & authorization status',
        '• <code>/stop</code> - Unsubscribe from alerts',
      ].join('\n');
      await this.sendMessage(chatId, help);
      return;
    }

    if (text.startsWith('/reject')) {
      const parts = text.split(/\s+/);
      const paymentId = parts[1];
      const reason = parts.slice(2).join(' ').trim() || undefined;
      if (!paymentId) {
        await this.sendMessage(chatId, '⚠️ Please provide a payment ID: <code>/reject SP-... [reason]</code>');
        return;
      }
      if (this.operatorRejectHandler) {
        try {
          await this.operatorRejectHandler(paymentId, reason, chatIdStr);
          await this.sendMessage(chatId, `❌ <b>Payment <code>${escapeHtml(paymentId)}</code> Rejected</b>`);
        } catch (err) {
          await this.sendMessage(chatId, `⚠️ Reject failed: ${(err as Error).message}`);
        }
      }
      return;
    }

    if (text.startsWith('/approve')) {
      const parts = text.split(/\s+/);
      const paymentId = parts[1];
      const utr = parts[2]?.trim();
      if (!paymentId || !utr) {
        await this.sendMessage(chatId, '⚠️ Usage: <code>/approve &lt;paymentId&gt; &lt;12-digit-UTR&gt;</code>');
        return;
      }
      if (!/^\d{12}$/.test(utr)) {
        await this.sendMessage(chatId, '⚠️ UTR must be a 12-digit number (e.g. <code>412389123456</code>).');
        return;
      }
      if (this.operatorConfirmHandler) {
        try {
          const proof = this.proofByPayment.get(paymentId);
          await this.operatorConfirmHandler(paymentId, {
            utr,
            proofFileId: proof?.fileId,
            approverChatId: chatIdStr,
            ocrAmountMatched: proof?.ocrAmountMatched,
          });
          this.awaitingProofForChat.delete(chatIdStr);
          this.awaitingTxIdForChat.delete(chatIdStr);
          await this.sendMessage(
            chatId,
            `✅ <b>Payment <code>${escapeHtml(paymentId)}</code> Approved!</b>\n🧾 <b>UTR:</b> <code>${escapeHtml(utr)}</code>\nConfirmed by operator.`,
          );
        } catch (err) {
          const msg = (err as Error).message;
          const isAlreadyApproved = (err as { code?: string })?.code === 'ALREADY_APPROVED' || /already approved/i.test(msg);
          if (isAlreadyApproved) {
            await this.sendMessage(chatId, `ℹ️ Payment <code>${escapeHtml(paymentId)}</code> was already approved.`);
          } else {
            await this.sendMessage(chatId, `⚠️ Approval failed: ${escapeHtml(msg)}`);
          }
        }
      }
      return;
    }

    // If chat was explicitly asked to input a UTR
    if (this.awaitingTxIdForChat.has(chatIdStr) && !text.startsWith('/')) {
      const paymentId = this.awaitingTxIdForChat.get(chatIdStr)!;
      const utr = text.trim();
      if (!/^\d{12}$/.test(utr)) {
        await this.sendMessage(chatId, '⚠️ UTR must be a 12-digit number (e.g. <code>412389123456</code>). Please try again:');
        return;
      }
      if (this.operatorConfirmHandler) {
        try {
          const proof = this.proofByPayment.get(paymentId);
          await this.operatorConfirmHandler(paymentId, {
            utr,
            proofFileId: proof?.fileId,
            approverChatId: chatIdStr,
            ocrAmountMatched: proof?.ocrAmountMatched,
          });
          this.awaitingTxIdForChat.delete(chatIdStr);
          this.awaitingProofForChat.delete(chatIdStr);
          await this.sendMessage(
            chatId,
            `✅ <b>Payment <code>${escapeHtml(paymentId)}</code> Approved!</b>\n🧾 <b>UTR:</b> <code>${escapeHtml(utr)}</code>\nConfirmed by operator.`,
          );
        } catch (err) {
          const msg = (err as Error).message;
          const isAlreadyApproved = (err as { code?: string })?.code === 'ALREADY_APPROVED' || /already approved/i.test(msg);
          if (isAlreadyApproved) {
            await this.sendMessage(chatId, `ℹ️ Payment <code>${escapeHtml(paymentId)}</code> was already approved.`);
          } else {
            await this.sendMessage(chatId, `⚠️ Approval failed: ${escapeHtml(msg)}`);
          }
        }
      }
      return;
    }

    // Default response for unrecognized text
    await this.sendMessage(
      chatId,
      'ℹ️ Send /help to view commands, or tap <b>📸 Attach payment screenshot</b> on a payment card.',
    );
  }
}

export const telegramService = new TelegramService();
