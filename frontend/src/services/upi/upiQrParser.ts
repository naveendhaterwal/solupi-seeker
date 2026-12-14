import type { ParsedUPIQR } from './types';

/**
 * Standard NPCI UPI VPA format: username@handle
 * Rejects whitespace and obviously malformed formats without
 * being overly restrictive against legitimate Indian handles.
 */
const VPA_REGEX = /^[a-zA-Z0-9.\-_]{1,256}@[a-zA-Z0-9.\-_]{2,64}$/;

/**
 * Validates a UPI ID / VPA.
 * Rules:
 *  - Must contain exactly one '@'
 *  - Username portion exists and has no whitespace
 *  - Handle portion exists and has no whitespace
 *  - No spaces or forbidden characters
 */
export function isValidUpiId(upiId: string): boolean {
  if (!upiId || typeof upiId !== 'string') return false;
  const trimmed = upiId.trim();
  if (/\s/.test(trimmed)) return false;
  return VPA_REGEX.test(trimmed);
}

/**
 * Extracts the handle/PSP portion from a UPI ID.
 * Example: 'merchant@okaxis' -> 'okaxis'
 * Example: 'abc@ybl' -> 'ybl'
 */
export function extractUpiHandle(upiId: string): string | null {
  if (!isValidUpiId(upiId)) return null;
  const parts = upiId.trim().toLowerCase().split('@');
  return parts.length === 2 && parts[1] ? parts[1] : null;
}

/**
 * Safely decodes a URL parameter value, treating '+' as a space
 * and protecting against malformed URI component exceptions.
 */
function safeDecode(val: string): string {
  try {
    return decodeURIComponent(val.replace(/\+/g, ' ')).trim().replace(/^["']|["']$/g, '');
  } catch {
    return val.replace(/\+/g, ' ').trim().replace(/^["']|["']$/g, '');
  }
}

/**
 * Parses an EMVCo / BharatQR formatted string (starting with '000201').
 * Commonly used across Indian merchant stands, soundboxes, and personal static QR stickers.
 */
export function parseEmvCoQr(raw: string): ParsedUPIQR | null {
  if (!raw.startsWith('000201')) return null;

  let i = 0;
  const tags: Record<string, string> = {};

  try {
    while (i < raw.length - 4) {
      const tag = raw.slice(i, i + 2);
      const len = parseInt(raw.slice(i + 2, i + 4), 10);
      if (isNaN(len) || len < 0 || i + 4 + len > raw.length) break;
      const value = raw.slice(i + 4, i + 4 + len);
      tags[tag] = value;
      i += 4 + len;
    }
  } catch {
    return null;
  }

  // Look for UPI VPA in merchant account info templates (Tags 26 to 51)
  let upiId: string | undefined = undefined;
  for (let t = 26; t <= 51; t++) {
    const tagKey = t.toString().padStart(2, '0');
    const template = tags[tagKey];
    if (template) {
      let j = 0;
      while (j < template.length - 4) {
        const subTag = template.slice(j, j + 2);
        const subLen = parseInt(template.slice(j + 2, j + 4), 10);
        if (isNaN(subLen) || subLen < 0 || j + 4 + subLen > template.length) break;
        const subVal = template.slice(j + 4, j + 4 + subLen);
        if (subTag === '01' && subVal.includes('@')) {
          const cleanVpa = safeDecode(subVal).toLowerCase();
          if (isValidUpiId(cleanVpa)) {
            upiId = cleanVpa;
            break;
          }
        }
        j += 4 + subLen;
      }
    }
    if (upiId) break;
  }

  // Some stickers carry a full upi:// link inside a template instead of a bare VPA sub-tag.
  if (!upiId) {
    for (const value of Object.values(tags)) {
      if (!/upi:\/\/pay\?|(^|[?&])pa=/i.test(value)) continue;
      const start = value.toLowerCase().indexOf('upi://');
      const nested = parseUpiQr(start >= 0 ? value.slice(start) : value);
      if (nested) return { ...nested, merchantName: nested.merchantName ?? (tags['59'] ? safeDecode(tags['59']) : undefined) };
    }
  }

  if (!upiId) return null;
  const upiHandle = extractUpiHandle(upiId);
  if (!upiHandle) return null;

  const rawPn = tags['59'] ? safeDecode(tags['59']).trim() : undefined;
  const merchantName = rawPn && !/^(null|undefined|none)$/i.test(rawPn) ? rawPn : undefined;
  // Tag 64 = merchant info in an alternate language; sub-tag 01 is the name.
  let merchantAltName: string | undefined;
  const t64 = tags['64'];
  if (t64) {
    let k = 0;
    while (k < t64.length - 4) {
      const st = t64.slice(k, k + 2);
      const sl = parseInt(t64.slice(k + 2, k + 4), 10);
      if (isNaN(sl) || sl < 0 || k + 4 + sl > t64.length) break;
      if (st === '01') merchantAltName = safeDecode(t64.slice(k + 4, k + 4 + sl)) || undefined;
      k += 4 + sl;
    }
  }
  const amountStr = tags['54'] ? tags['54'].trim() : undefined;
  const num = amountStr ? Number(amountStr) : NaN;
  const amount = !isNaN(num) && num > 0 && isFinite(num) ? Math.round(num * 100) / 100 : undefined;
  const mc = tags['52']?.trim();

  return {
    upiId,
    merchantName,
    merchantAltName,
    amount,
    currency: 'INR',
    transactionNote: undefined,
    referenceId: undefined,
    rawUri: `upi://pay?pa=${encodeURIComponent(upiId)}${merchantName ? `&pn=${encodeURIComponent(merchantName)}` : ''}`,
    upiHandle,
    mc,
  };
}

/**
 * Parses a standard Indian UPI QR code / URI string or a standalone UPI ID.
 * Supports:
 * - Standard upi://pay?...
 * - App-specific deep links: tez://, phonepe://, paytmmp://, bhim://, cred://
 * - Web URLs wrapping UPI parameters (https://...?pa=...)
 * - BharatQR / EMVCo format (000201...)
 * - Standalone UPI IDs (merchant@okaxis)
 *
 * Returns ParsedUPIQR if valid, or null if the URI is not a valid UPI payment QR.
 */
export function parseUpiQr(rawInput: string): ParsedUPIQR | null {
  if (!rawInput || typeof rawInput !== 'string') return null;

  const raw = rawInput.trim();

  // 1. EMVCo / BharatQR standard format (used on merchant stands & static stickers)
  if (raw.startsWith('000201')) {
    const emv = parseEmvCoQr(raw);
    if (emv) return emv;
  }

  // 2. Protocol / deep link check:
  // Supported schemes: upi://pay, tez://upi/pay (GPay), phonepe://pay, paytmmp://pay, bhim://pay, cred://pay, or any web URL with pa=
  const hasUpiScheme = /^(upi|tez|phonepe|paytmmp|bhim|cred):\/\/(upi\/)?pay(\?.*)?$/i.test(raw);
  const hasWebUpi = /^https?:\/\/.*\?[^#]*\bpa=/i.test(raw);
  const hasRawQuery = raw.startsWith('pa=') || raw.includes('?pa=') || raw.includes('&pa=');

  if (!hasUpiScheme && !hasWebUpi && !hasRawQuery) {
    if (isValidUpiId(raw)) {
      const upiHandle = extractUpiHandle(raw);
      if (upiHandle) {
        return {
          upiId: raw.toLowerCase(),
          merchantName: undefined,
          amount: undefined,
          currency: 'INR',
          transactionNote: undefined,
          referenceId: undefined,
          rawUri: `upi://pay?pa=${encodeURIComponent(raw)}`,
          upiHandle,
        };
      }
    }
    return null;
  }

  const queryIndex = raw.indexOf('?');
  const queryString = queryIndex !== -1 ? raw.slice(queryIndex + 1) : raw;
  if (!queryString) {
    return null;
  }

  // Parse query parameters
  const params: Record<string, string> = {};
  const pairs = queryString.split(/[&#]/);
  for (const pair of pairs) {
    if (!pair) continue;
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;
    const key = pair.slice(0, eqIdx).trim().toLowerCase();
    const value = pair.slice(eqIdx + 1);
    if (key) {
      params[key] = value;
    }
  }

  // 1. Mandatory payee UPI ID ('pa')
  const rawPa = params['pa'];
  if (!rawPa) {
    return null;
  }
  const decodedPa = safeDecode(rawPa).toLowerCase();
  if (!isValidUpiId(decodedPa)) {
    return null;
  }

  const upiHandle = extractUpiHandle(decodedPa);
  if (!upiHandle) {
    return null;
  }

  // 2. Payee / Merchant Name ('pn')
  let merchantName: string | undefined = undefined;
  if (params['pn']) {
    const decodedName = safeDecode(params['pn']).trim();
    // Some apps (Slice) write the literal text "null" when the payee has no name; treat it as missing.
    if (decodedName.length > 0 && !/^(null|undefined|none)$/i.test(decodedName)) {
      merchantName = decodedName;
    }
  }

  // 3. Amount ('am') - optional
  let amount: number | undefined = undefined;
  if (params['am']) {
    const decodedAm = safeDecode(params['am']);
    const num = Number(decodedAm);
    if (!isNaN(num) && num > 0 && isFinite(num)) {
      // Normalize to 2 decimal places precision
      amount = Math.round(num * 100) / 100;
    }
  }

  // 4. Currency ('cu') - defaults to INR
  let currency = 'INR';
  if (params['cu']) {
    const decodedCu = safeDecode(params['cu']).toUpperCase();
    if (decodedCu.length > 0) {
      currency = decodedCu;
    }
  }

  // 5. Transaction Note ('tn') - optional
  let transactionNote: string | undefined = undefined;
  if (params['tn']) {
    const decodedTn = safeDecode(params['tn']);
    if (decodedTn.length > 0) {
      transactionNote = decodedTn;
    }
  }

  // 6. Reference ID ('tr') - optional
  let referenceId: string | undefined = undefined;
  if (params['tr']) {
    const decodedTr = safeDecode(params['tr']);
    if (decodedTr.length > 0) {
      referenceId = decodedTr;
    }
  }

  // 7. Merchant Category Code ('mc') - optional
  const mc = params['mc']?.trim();

  return {
    upiId: decodedPa,
    merchantName,
    amount,
    currency,
    transactionNote,
    referenceId,
    rawUri: raw,
    upiHandle,
    mc,
  };
}
