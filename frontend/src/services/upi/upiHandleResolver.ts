import type { MerchantInfo, ParsedUPIQR, UPIHandleMetadata } from './types';

/**
 * Centralized registry of known Indian UPI handles, providers, and underlying banks.
 *
 * CRITICAL SAFETY RULE (per system guidelines):
 * Never claim "This merchant definitely banks with XYZ Bank" solely because
 * the handle is @ybl, @ibl, @apl, etc. In multi-bank PSP networks (like PhonePe
 * or Amazon Pay), the handle indicates the PSP gateway, not the merchant's
 * underlying settlement bank.
 *
 * For such handles, bankName MUST be undefined and confidence must not be 'high'.
 */
const UPI_HANDLE_MAP: Record<string, { providerName: string; bankName?: string; confidence: 'high' | 'medium' | 'low' }> = {
  // --- Google Pay Co-Branded Bank Handles (1:1 bank issued) ---
  okaxis: {
    providerName: 'Axis Bank (Google Pay)',
    bankName: 'Axis Bank',
    confidence: 'high',
  },
  okhdfcbank: {
    providerName: 'HDFC Bank (Google Pay)',
    bankName: 'HDFC Bank',
    confidence: 'high',
  },
  oksbi: {
    providerName: 'State Bank of India (Google Pay)',
    bankName: 'State Bank of India',
    confidence: 'high',
  },
  okicici: {
    providerName: 'ICICI Bank (Google Pay)',
    bankName: 'ICICI Bank',
    confidence: 'high',
  },

  // --- PhonePe Handles (Safety Rule: Multi-bank PSP; do not assume settlement bank) ---
  ybl: {
    providerName: 'PhonePe (YES Bank)',
    bankName: undefined,
    confidence: 'medium',
  },
  ibl: {
    providerName: 'PhonePe (ICICI Bank)',
    bankName: undefined,
    confidence: 'medium',
  },
  axl: {
    providerName: 'PhonePe (Axis Bank)',
    bankName: undefined,
    confidence: 'medium',
  },

  // --- Paytm Handles ---
  paytm: {
    providerName: 'Paytm Payments Bank',
    bankName: 'Paytm Payments Bank',
    confidence: 'medium',
  },
  ptaxis: {
    providerName: 'Paytm (Axis Bank)',
    bankName: undefined,
    confidence: 'medium',
  },
  pthdfc: {
    providerName: 'Paytm (HDFC Bank)',
    bankName: undefined,
    confidence: 'medium',
  },
  ptsbi: {
    providerName: 'Paytm (State Bank of India)',
    bankName: undefined,
    confidence: 'medium',
  },
  ptyes: {
    providerName: 'Paytm (YES Bank)',
    bankName: undefined,
    confidence: 'medium',
  },

  // --- Amazon Pay Handles ---
  apl: {
    providerName: 'Amazon Pay (Axis Bank)',
    bankName: undefined,
    confidence: 'medium',
  },
  rapl: {
    providerName: 'Amazon Pay (RBL Bank)',
    bankName: undefined,
    confidence: 'medium',
  },

  // --- Slice Handles ---
  slc: {
    providerName: 'Slice (Axis Bank)',
    bankName: 'Axis Bank',
    confidence: 'high',
  },

  // --- WhatsApp Pay Handles ---
  waaxis: {
    providerName: 'WhatsApp Pay (Axis Bank)',
    bankName: undefined,
    confidence: 'medium',
  },
  wahdfc: {
    providerName: 'WhatsApp Pay (HDFC Bank)',
    bankName: undefined,
    confidence: 'medium',
  },
  waicici: {
    providerName: 'WhatsApp Pay (ICICI Bank)',
    bankName: undefined,
    confidence: 'medium',
  },
  wasbi: {
    providerName: 'WhatsApp Pay (SBI)',
    bankName: undefined,
    confidence: 'medium',
  },

  // --- Direct Bank First-Party UPI Apps ---
  sbi: {
    providerName: 'State Bank of India (BHIM SBI Pay)',
    bankName: 'State Bank of India',
    confidence: 'high',
  },
  hdfcbank: {
    providerName: 'HDFC Bank (PayZapp)',
    bankName: 'HDFC Bank',
    confidence: 'high',
  },
  icici: {
    providerName: 'ICICI Bank (iMobile)',
    bankName: 'ICICI Bank',
    confidence: 'high',
  },
  axisbank: {
    providerName: 'Axis Bank (Axis Pay)',
    bankName: 'Axis Bank',
    confidence: 'high',
  },
  kotak: {
    providerName: 'Kotak Mahindra Bank',
    bankName: 'Kotak Mahindra Bank',
    confidence: 'high',
  },
  indus: {
    providerName: 'IndusInd Bank',
    bankName: 'IndusInd Bank',
    confidence: 'high',
  },
  pnb: {
    providerName: 'Punjab National Bank',
    bankName: 'Punjab National Bank',
    confidence: 'high',
  },
  barodampay: {
    providerName: 'Bank of Baroda',
    bankName: 'Bank of Baroda',
    confidence: 'high',
  },
  cnrb: {
    providerName: 'Canara Bank',
    bankName: 'Canara Bank',
    confidence: 'high',
  },
  federal: {
    providerName: 'Federal Bank',
    bankName: 'Federal Bank',
    confidence: 'high',
  },
  idfcbank: {
    providerName: 'IDFC FIRST Bank',
    bankName: 'IDFC FIRST Bank',
    confidence: 'high',
  },
  rbl: {
    providerName: 'RBL Bank',
    bankName: 'RBL Bank',
    confidence: 'high',
  },
  aubank: {
    providerName: 'AU Small Finance Bank',
    bankName: 'AU Small Finance Bank',
    confidence: 'high',
  },
  unionbank: {
    providerName: 'Union Bank of India',
    bankName: 'Union Bank of India',
    confidence: 'high',
  },
  boi: {
    providerName: 'Bank of India',
    bankName: 'Bank of India',
    confidence: 'high',
  },
  centralbank: {
    providerName: 'Central Bank of India',
    bankName: 'Central Bank of India',
    confidence: 'high',
  },
  indianbank: {
    providerName: 'Indian Bank',
    bankName: 'Indian Bank',
    confidence: 'high',
  },
  uco: {
    providerName: 'UCO Bank',
    bankName: 'UCO Bank',
    confidence: 'high',
  },
  citi: {
    providerName: 'Citi Bank',
    bankName: 'Citi Bank',
    confidence: 'high',
  },
  dbs: {
    providerName: 'DBS Bank',
    bankName: 'DBS Bank',
    confidence: 'high',
  },
  sc: {
    providerName: 'Standard Chartered Bank',
    bankName: 'Standard Chartered Bank',
    confidence: 'high',
  },
  hsbc: {
    providerName: 'HSBC Bank',
    bankName: 'HSBC Bank',
    confidence: 'high',
  },
  yesbank: {
    providerName: 'YES Bank',
    bankName: 'YES Bank',
    confidence: 'high',
  },

  // --- Merchant Aggregators ---
  bharatpe: {
    providerName: 'BharatPe',
    bankName: undefined,
    confidence: 'medium',
  },
  postpe: {
    providerName: 'BharatPe (postpe)',
    bankName: undefined,
    confidence: 'medium',
  },
  razorpay: {
    providerName: 'Razorpay',
    bankName: undefined,
    confidence: 'medium',
  },
  cred: {
    providerName: 'CRED',
    bankName: undefined,
    confidence: 'medium',
  },

  // --- NPCI BHIM Default ---
  upi: {
    providerName: 'BHIM UPI (NPCI)',
    bankName: undefined,
    confidence: 'low',
  },
};

/**
 * Resolves metadata for a UPI handle (e.g. 'okaxis', 'ybl', 'sbi').
 * Always returns a structured UPIHandleMetadata object.
 * If handle is unrecognized, bankName and providerName are undefined with confidence 'unknown'.
 */
export function resolveUpiHandle(handle: string): UPIHandleMetadata {
  if (!handle) {
    return { handle: '', providerName: undefined, bankName: undefined, confidence: 'unknown' };
  }

  const cleanHandle = handle.trim().toLowerCase();
  const match = UPI_HANDLE_MAP[cleanHandle];

  if (!match) {
    return {
      handle: cleanHandle,
      providerName: undefined,
      bankName: undefined,
      confidence: 'unknown',
    };
  }

  return {
    handle: cleanHandle,
    providerName: match.providerName,
    bankName: match.bankName,
    confidence: match.confidence,
  };
}

/**
 * Extracts a 10-digit phone number from a UPI ID if available.
 * Example: '9876543210@slc' -> '9876543210'
 */
export function extractPhoneNumberFromUpi(upiId: string): string | null {
  if (!upiId) return null;
  const username = upiId.includes('@') ? upiId.split('@')[0] : upiId;
  const digits = username.replace(/\D/g, '');
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length > 10) return digits.slice(-10);
  return null;
}

/**
 * Derives a human-readable merchant name from the username portion of a UPI ID
 * when the QR code does not include an explicit 'pn' attribute.
 * If a phone number is detected, uses the number as a placeholder.
 *
 * Example: 'super_mart@okaxis' -> 'Super Mart'
 * Example: '9876543210@slc' -> '9876543210'
 */
export function formatFallbackName(upiId: string): string {
  const phone = extractPhoneNumberFromUpi(upiId);
  if (phone) return phone;

  const username = upiId.split('@')[0] ?? 'Merchant';
  const words = username
    .replace(/[._-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return 'UPI Merchant';

  return words
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Generates 1-2 character uppercase initials for avatars:
 * Single word -> 1 character (e.g. "Testshop" -> "T")
 * Multiple words -> 2 characters (e.g. "Third Wave Coffee" -> "TW")
 * Phone numbers / digits -> 2 characters (e.g. "9876543210" -> "98")
 */
export function getInitials(name: string): string {
  const trimmed = name.trim();
  const digitsOnly = /^\d+$/.test(trimmed);
  if (digitsOnly) {
    return trimmed.length >= 2 ? trimmed.slice(0, 2) : trimmed.slice(0, 1);
  }
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'UM';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return ((parts[0][0] ?? '') + (parts[1] ? parts[1][0] : parts[parts.length - 1][0] ?? '')).toUpperCase();
}

/**
 * Transforms a ParsedUPIQR object into a complete MerchantInfo model
 * ready for display in the Merchant Detected screen and throughout the payment flow.
 * Priority:
 * 1. User / Merchant name from UPI QR ('pn' parameter)
 * 2. Mobile number from UPI ID as placeholder (if UPI ID is a phone number)
 * 3. Formatted fallback from UPI ID username
 */
export function resolveMerchantFromUpiQr(qr: ParsedUPIQR): MerchantInfo {
  const handleMeta = resolveUpiHandle(qr.upiHandle);
  const rawPn = qr.merchantName && qr.merchantName.trim().length > 0
    ? qr.merchantName.trim().replace(/^["']|["']$/g, '')
    : undefined;

  const displayName = rawPn || formatFallbackName(qr.upiId);

  const isPersonal = qr.mc === '0000' || !handleMeta.bankName;
  const category = isPersonal ? 'Personal / P2P' : 'UPI Merchant';

  return {
    id: `qr_${qr.upiId.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase()}`,
    name: displayName,
    upiId: qr.upiId,
    upiHandle: qr.upiHandle,
    providerName: handleMeta.providerName,
    bankName: handleMeta.bankName,
    bankConfidence: handleMeta.confidence,
    amount: qr.amount,
    currency: qr.currency ?? 'INR',
    category,
    initials: getInitials(displayName),
    verified: handleMeta.confidence === 'high',
  };
}
