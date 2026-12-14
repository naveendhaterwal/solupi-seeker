import { payeeDisplayName } from '@/services/upi/merchantName';

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const usd = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ₹1,14,900 — Indian digit grouping, 2 decimal places for paise when present. */
export function formatINR(value: number, opts: { sign?: '+' | '-' } = {}) {
  const hasDecimals = value % 1 !== 0;
  const formatter = hasDecimals
    ? new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : inr;
  const body = `₹${formatter.format(Math.abs(value))}`;
  return opts.sign ? `${opts.sign} ${body}` : body;
}

/** Price of one token in rupees: ₹5,618.40 for SOL, ₹0.0001768 for BONK (4 significant digits under ₹1). */
export function formatInrPrice(price: number): string {
  if (!isFinite(price) || price <= 0) return '—';
  return price >= 1
    ? `₹${price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : `₹${price.toLocaleString('en-IN', { maximumSignificantDigits: 4 })}`;
}

/** "1 SOL = ₹5,618.40": the rate a payment is charged at, one format for Confirm and Approve. */
export function formatRate(symbol: string, inrPerToken: number): string {
  const price = formatInrPrice(inrPerToken);
  return price === '—' ? '—' : `1 ${symbol} = ${price}`;
}

/** Formats an integer or float with Indian comma grouping without the currency symbol. */
export function formatNumber(value: number) {
  return inr.format(value);
}

/** 1,284.52 USDC */
export function formatUSDC(value: number, withUnit = true) {
  return withUnit ? `${usd.format(value)} USDC` : usd.format(value);
}

/** $1,284.52 */
export function formatUSD(value: number) {
  return `$${usd.format(value)}`;
}

export function formatSOL(value: number, digits = 2) {
  return `${value.toFixed(digits)} SOL`;
}

/**
 * Floors a token amount/balance to the given decimal places so it never rounds up.
 * e.g. 0.00999 SOL with 4 decimals -> "0.0099", 0.00999 with 2 decimals -> "0.00"
 */
export function floorTokenAmount(value: number, decimals: number): string {
  if (!isFinite(value) || value <= 0) {
    return (0).toFixed(decimals);
  }
  const factor = 10 ** decimals;
  const floored = Math.floor(value * factor + 1e-9) / factor;
  return floored.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** Wallet-list amount: floored (never shows more than you hold), trailing zeros dropped. 2 → "2", 0.05 → "0.05". */
export function formatTokenAmount(value: number, maxDecimals: number): string {
  if (!isFinite(value) || value <= 0) return '0';
  const factor = 10 ** maxDecimals;
  const floored = Math.floor(value * factor + 1e-9) / factor;
  return floored.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: maxDecimals });
}

/** Decimals worth showing for a token amount: big amounts need fewer (2,96,210.53 BONK), small ones more (0.001257 SOL). */
export function tokenDisplayDigits(amount: number): number {
  const a = Math.abs(amount);
  return a >= 1000 ? 2 : a >= 1 ? 4 : 6;
}

/** A token amount someone paid or will pay, for reading: 296210.526316 → "2,96,210.53". The exact amount still goes on-chain. */
export function formatTokenDisplay(amount: number): string {
  if (!isFinite(amount) || amount <= 0) return '0';
  return amount.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: tokenDisplayDigits(amount) });
}

/** Lamports → "0.001257": the exact SOL a payment moves, so Confirm, Approve and Waiting all show the same number. */
export function formatSolLamports(lamports: string | number | bigint): string {
  return formatTokenAmount(Number(lamports) / 1e9, 6);
}

/** 7xKXtg2C…92Lm → 7xK...92Lm */
export function shortAddress(address: string, head = 3, tail = 4) {
  if (address.length <= head + tail + 3) return address;
  return `${address.slice(0, head)}...${address.slice(-tail)}`;
}

export function calculateFeeInr(inrAmount: number): number {
  return Math.max(Math.round(inrAmount * 0.005 * 100) / 100, 1.0);
}

export function inrToUsdc(inrAmount: number, rate: number) {
  if (rate <= 0) return 0;
  const feeInr = calculateFeeInr(inrAmount);
  const totalInr = inrAmount + feeInr;
  const paise = Math.round(totalInr * 100);
  const cents = Math.ceil(paise / rate - 1e-9);
  return cents / 100;
}

/**
 * Extracts a phone number (e.g. 10-digit Indian mobile number) from a UPI ID or string.
 * Example: '9876543210@slc' -> '9876543210'
 * Example: '+919876543210@paytm' -> '9876543210'
 * Example: '919876543210@axl' -> '9876543210'
 */
export function extractPhoneNumberFromUpi(upiIdOrName: string): string | null {
  if (!upiIdOrName) return null;
  const username = upiIdOrName.includes('@') ? upiIdOrName.split('@')[0] : upiIdOrName;
  const digits = username.replace(/\D/g, '');
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length > 10) return digits.slice(-10);
  return null;
}

/**
 * Title-cases a party name derived from a VPA, or preserves a phone number as placeholder.
 * Example: 'testshop@okaxis' -> 'Testshop', 'super_mart@okhdfc' -> 'Super Mart'
 * Example: '9876543210@slc' -> '9876543210'
 */
export function formatFallbackName(upiIdOrName: string): string {
  // A UPI ID goes through the same rules as a scanned QR (machine IDs → "<App> merchant").
  if (upiIdOrName.includes('@')) return payeeDisplayName(upiIdOrName.trim()).name;
  const phone = extractPhoneNumberFromUpi(upiIdOrName);
  if (phone) return phone;

  const username = (upiIdOrName.includes('@') ? upiIdOrName.split('@')[0] : upiIdOrName) ?? 'Merchant';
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
 * Derives avatar initials from a merchant or person name, or 2 digits for phone numbers.
 * Single word -> 1 initial (e.g. "Testshop" -> "T", "Amazon" -> "A")
 * Multiple words -> 2 initials (e.g. "Third Wave Coffee" -> "TW", "Kumar General Store" -> "KG")
 * Phone number / digits -> first 2 digits (e.g. "9876543210" -> "98")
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
 * Formats rupee amount for quiet transaction history:
 * Whole rupees: no decimals and no .00 (e.g. 1299 -> "₹1,299", 240 -> "₹240")
 * Fractional rupees: 2 decimal places (e.g. 478.92 -> "₹478.92")
 */
export function formatActivityAmount(value: number): string {
  return formatINR(value);
}

/**
 * Formats crypto equivalent rounded UP to match the backend quote.
 * USDC: 2 decimal places (₹240 -> "2.54")
 * SOL: 4 decimal places
 */
export function formatCryptoEquivalent(
  inrAmount: number,
  feeInr: number,
  rate: number,
  token: 'USDC' | 'SOL' = 'USDC',
): string {
  if (rate <= 0 || inrAmount <= 0) return token === 'USDC' ? '0.00' : '0.0000';
  const totalInr = inrAmount + feeInr;
  if (token === 'USDC') {
    const paise = Math.round(totalInr * 100);
    const cents = Math.ceil(paise / rate - 1e-9);
    return (cents / 100).toFixed(2);
  } else {
    const lamports = Math.ceil(Math.round(totalInr * 10000) / rate - 1e-9);
    return (lamports / 10000).toFixed(4);
  }
}
