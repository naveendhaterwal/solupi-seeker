import { env } from '../../config/env.js';
import { HttpError } from '../../utils/errors.js';
import { log } from '../../utils/logger.js';
import { getPayment } from './paymentService.js';

export interface CachedProof {
  buffer: Buffer;
  contentType: string;
}

const MAX_CACHE_ENTRIES = 20;
const MAX_ENTRY_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

const proofCache = new Map<string, CachedProof>();

export function clearProofCache() {
  proofCache.clear();
}

export function getCachedProof(paymentId: string): CachedProof | undefined {
  return proofCache.get(paymentId);
}

export type ProofDeps = {
  getPayment?: typeof getPayment;
  fetch?: typeof fetch;
};

/**
 * Retrieves the operator's payment proof screenshot for a payment.
 *
 * Auth: the same as GET /api/payments/:id today (the payment ID is the capability).
 *
 * SECURITY: the Telegram file URL contains the bot token. Never return it,
 * log it, or put it in an error message. Log only the payment ID and the status.
 */
export async function getPaymentProof(
  paymentId: string,
  deps: ProofDeps = {},
): Promise<CachedProof> {
  const fetchFn = deps.fetch ?? fetch;
  const getPaymentFn = deps.getPayment ?? getPayment;

  const payment = await getPaymentFn(paymentId);
  if (!payment.upiProofFileId) {
    throw new HttpError(404, 'NO_PROOF', 'Payment has no proof image');
  }

  const cached = proofCache.get(paymentId);
  if (cached) {
    // Re-insert to keep LRU order
    proofCache.delete(paymentId);
    proofCache.set(paymentId, cached);
    return cached;
  }

  const token = env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    log.warn('UPI', `Telegram token not configured for payment ${paymentId}`);
    throw new HttpError(502, 'PROOF_UNAVAILABLE', 'Payment proof is unavailable');
  }

  let filePath: string;
  try {
    const getFileUrl = `https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(payment.upiProofFileId)}`;
    const res = await fetchFn(getFileUrl, {
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) {
      log.warn('UPI', `Telegram getFile failed for payment ${paymentId}: status ${res.status}`);
      throw new HttpError(502, 'PROOF_UNAVAILABLE', 'Payment proof is unavailable');
    }
    const data = (await res.json()) as { ok?: boolean; result?: { file_path?: string } };
    if (!data?.ok || !data.result?.file_path) {
      log.warn('UPI', `Telegram getFile invalid response for payment ${paymentId}`);
      throw new HttpError(502, 'PROOF_UNAVAILABLE', 'Payment proof is unavailable');
    }
    filePath = data.result.file_path;
  } catch (err) {
    if (err instanceof HttpError) throw err;
    // SECURITY: Never log or leak err, as it might contain the bot token or full URL
    log.warn('UPI', `Failed to get proof file path for ${paymentId}`);
    throw new HttpError(502, 'PROOF_UNAVAILABLE', 'Payment proof is unavailable');
  }

  let buffer: Buffer;
  let contentType = 'image/jpeg';
  try {
    const downloadUrl = `https://api.telegram.org/file/bot${token}/${filePath}`;
    const res = await fetchFn(downloadUrl, {
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) {
      log.warn('UPI', `Telegram download failed for payment ${paymentId}: status ${res.status}`);
      throw new HttpError(502, 'PROOF_UNAVAILABLE', 'Payment proof is unavailable');
    }
    const rawContentType = res.headers.get('content-type');
    if (rawContentType && rawContentType.startsWith('image/')) {
      contentType = rawContentType;
    } else if (filePath.endsWith('.png')) {
      contentType = 'image/png';
    } else if (filePath.endsWith('.webp')) {
      contentType = 'image/webp';
    }
    const arrayBuf = await res.arrayBuffer();
    buffer = Buffer.from(arrayBuf);
  } catch (err) {
    if (err instanceof HttpError) throw err;
    // SECURITY: Never log or leak err, as it might contain the bot token or full URL
    log.warn('UPI', `Failed to download proof image for ${paymentId}`);
    throw new HttpError(502, 'PROOF_UNAVAILABLE', 'Payment proof is unavailable');
  }

  // Cache in memory: at most 20 entries and 2 MB each
  if (buffer.byteLength <= MAX_ENTRY_SIZE_BYTES) {
    if (proofCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = proofCache.keys().next().value;
      if (oldestKey) proofCache.delete(oldestKey);
    }
    proofCache.set(paymentId, { buffer, contentType });
  }

  return { buffer, contentType };
}
