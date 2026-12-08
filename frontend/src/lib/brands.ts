import { colors } from '@/theme/colors';
import { BADGES_DATA, BRANDS_DATA, type BadgeKey, type BrandKey } from '@/data/brands';
import { resolveUpiHandle } from '@/services/upi/upiHandleResolver';
import { formatFallbackName, getInitials } from './format';

export type BrandVisual = {
  kind: 'brand';
  brandKey: BrandKey;
  name: string;
  initials?: string;
  d: string;
  bg: string;
  fg: string;
};

export type BadgeVisual = {
  kind: 'badge';
  name: string;
  initials: string;
  badgeKey: BadgeKey;
  badge: {
    name: string;
    d: string;
    bg: string;
    fg: string;
  };
};

export type TintVisual = {
  kind: 'tint';
  name: string;
  initials: string;
  tintIndex: number;
  bg: string;
  fg: string;
};

export type PartyVisual = BrandVisual | BadgeVisual | TintVisual;

/**
 * Deterministic string hash for VPA color selection (mod 6).
 */
export function hashVpa(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/**
 * Known merchant VPA patterns.
 * Never match on merchant name alone!
 */
const BRAND_VPA_PATTERNS: { key: BrandKey; pattern: RegExp }[] = [
  {
    key: 'amazon',
    pattern: /^(amazon|amazonpay|amzn)(?:[._-][a-z0-9]+)?@/i,
  },
  {
    key: 'swiggy',
    pattern: /^(swiggy|swiggypay)(?:[._-][a-z0-9]+)?@/i,
  },
  {
    key: 'zomato',
    pattern: /^zomato(?:[._-][a-z0-9]+)?@/i,
  },
  {
    key: 'flipkart',
    pattern: /^flipkart(?:[._-][a-z0-9]+)?@/i,
  },
  {
    key: 'uber',
    pattern: /^uber(?:[._-][a-z0-9]+)?@/i,
  },
];

/**
 * Matches Amazon-specific PSP handles (e.g. user@apl, merchant@rapl)
 */
const AMAZON_PSP_HANDLES = new Set(['apl', 'rapl', 'yapl']);

/**
 * Pure function to resolve the visual representation for a payee / transaction party:
 * 1. Brand logo when the VPA matches a known merchant pattern (never on name alone).
 * 2. Initials + PSP/bank badge from upiHandleResolver.
 * 3. Tinted initial: tint = hash(VPA) % 6.
 */
export function resolvePartyVisual(
  merchantUpi?: string | null,
  merchantName?: string | null,
): PartyVisual {
  const vpa = (merchantUpi ?? '').trim().toLowerCase();
  const rawName = (merchantName ?? '').trim();
  const displayName = rawName.length > 0 ? (rawName.includes('@') ? formatFallbackName(rawName) : rawName) : (vpa ? formatFallbackName(vpa) : 'UPI Merchant');
  const initials = getInitials(displayName);

  // 1. Brand match: check VPA pattern only (Rule: never match on name alone)
  if (vpa) {
    for (const { key, pattern } of BRAND_VPA_PATTERNS) {
      if (pattern.test(vpa)) {
        const brand = BRANDS_DATA[key];
        return {
          kind: 'brand',
          brandKey: key,
          name: brand.name,
          initials,
          d: brand.d,
          bg: brand.bg,
          fg: brand.fg,
        };
      }
    }

    const handle = vpa.includes('@') ? vpa.split('@')[1] : '';
    if (AMAZON_PSP_HANDLES.has(handle)) {
      const brand = BRANDS_DATA.amazon;
      return {
        kind: 'brand',
        brandKey: 'amazon',
        name: brand.name,
        initials,
        d: brand.d,
        bg: brand.bg,
        fg: brand.fg,
      };
    }
  }

  // 2. PSP / Bank badge from upiHandleResolver
  if (vpa && vpa.includes('@')) {
    const handle = vpa.split('@')[1];
    const meta = resolveUpiHandle(handle);

    let badgeKey: BadgeKey | null = null;
    const providerLower = (meta.providerName ?? '').toLowerCase();
    const bankLower = (meta.bankName ?? '').toLowerCase();

    if (bankLower.includes('hdfc') || handle.includes('hdfc')) {
      badgeKey = 'hdfcbank';
    } else if (bankLower.includes('icici') || handle.includes('icici')) {
      badgeKey = 'icicibank';
    } else if (providerLower.includes('phonepe') || ['ybl', 'ibl', 'axl'].includes(handle)) {
      badgeKey = 'phonepe';
    } else if (providerLower.includes('paytm') || handle === 'paytm' || handle.startsWith('pt')) {
      badgeKey = 'paytm';
    } else if (providerLower.includes('google pay')) {
      badgeKey = 'googlepay';
    }

    if (badgeKey) {
      const badge = BADGES_DATA[badgeKey];
      return {
        kind: 'badge',
        name: displayName,
        initials,
        badgeKey,
        badge: {
          name: badge.name,
          d: badge.d,
          bg: badge.bg,
          fg: badge.fg,
        },
      };
    }
  }

  // 3. Tinted initial: tint = hash(VPA) % 6 (single initial monogram per Figma spec)
  const keyToHash = vpa || displayName;
  const tintIndex = Math.abs(hashVpa(keyToHash)) % colors.avatarTints.length;
  const tint = colors.avatarTints[tintIndex];
  const singleInitial = displayName.trim().charAt(0).toUpperCase() || 'U';

  return {
    kind: 'tint',
    name: displayName,
    initials: singleInitial,
    tintIndex,
    bg: tint.bg,
    fg: tint.fg,
  };
}
