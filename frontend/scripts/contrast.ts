import { colors } from '../src/theme/colors';

type RGB = [number, number, number];

function parseColor(hexOrRgba: string, bg: RGB = [8, 8, 8]): RGB {
  if (hexOrRgba.startsWith('#')) {
    let hex = hexOrRgba.slice(1);
    if (hex.length === 3) {
      hex = hex.split('').map((c) => c + c).join('');
    }
    const num = parseInt(hex.slice(0, 6), 16);
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }
  const match = hexOrRgba.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
  if (match) {
    const r = parseInt(match[1], 10);
    const g = parseInt(match[2], 10);
    const b = parseInt(match[3], 10);
    const a = match[4] !== undefined ? parseFloat(match[4]) : 1;
    // Composite over background
    return [
      Math.round(r * a + bg[0] * (1 - a)),
      Math.round(g * a + bg[1] * (1 - a)),
      Math.round(b * a + bg[2] * (1 - a)),
    ];
  }
  throw new Error(`Unsupported color format: ${hexOrRgba}`);
}

function relativeLuminance([r, g, b]: RGB): number {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

function contrast(fgStr: string, bgStr: string): number {
  const bgRgb = parseColor(bgStr);
  const fgRgb = parseColor(fgStr, bgRgb);
  const l1 = relativeLuminance(fgRgb);
  const l2 = relativeLuminance(bgRgb);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

interface ContrastCheck {
  name: string;
  fg: string;
  bg: string;
  minRatio: number;
}

const checks: ContrastCheck[] = [
  // text on bg
  { name: 'text.primary on bg', fg: colors.text.primary, bg: colors.bg, minRatio: 4.5 },
  { name: 'text.secondary on bg', fg: colors.text.secondary, bg: colors.bg, minRatio: 4.5 },
  { name: 'text.muted on bg', fg: colors.text.muted, bg: colors.bg, minRatio: 4.5 },

  // text on card
  { name: 'text.primary on card', fg: colors.text.primary, bg: colors.card, minRatio: 4.5 },
  { name: 'text.secondary on card', fg: colors.text.secondary, bg: colors.card, minRatio: 4.5 },
  { name: 'text.muted on card', fg: colors.text.muted, bg: colors.card, minRatio: 4.5 },

  // text on raised
  { name: 'text.primary on raised', fg: colors.text.primary, bg: colors.raised, minRatio: 4.5 },
  { name: 'text.secondary on raised', fg: colors.text.secondary, bg: colors.raised, minRatio: 4.5 },
  { name: 'text.muted on raised', fg: colors.text.muted, bg: colors.raised, minRatio: 4.5 },

  // actions
  { name: 'action.onPrimary on action.primary', fg: colors.action.onPrimary, bg: colors.action.primary, minRatio: 4.5 },
  { name: 'action.onSecondary on action.secondary', fg: colors.action.onSecondary, bg: colors.action.secondary, minRatio: 4.5 },

  // statuses on card
  { name: 'status.success.fg on card', fg: colors.status.success.fg, bg: colors.card, minRatio: 4.5 },
  { name: 'status.warning.fg on card', fg: colors.status.warning.fg, bg: colors.card, minRatio: 4.5 },
  { name: 'status.error.fg on card', fg: colors.status.error.fg, bg: colors.card, minRatio: 4.5 },
  { name: 'status.neutral.fg on card', fg: colors.status.neutral.fg, bg: colors.card, minRatio: 4.5 },

  // nav
  { name: 'nav.inactive on nav.bg', fg: colors.nav.inactive, bg: colors.nav.bg, minRatio: 4.5 },
  { name: 'nav.active on nav.bg', fg: colors.nav.active, bg: colors.nav.bg, minRatio: 4.5 },
];

let failed = 0;

console.log('=== WCAG Contrast Verification ===\n');

for (const check of checks) {
  const ratio = contrast(check.fg, check.bg);
  const ratioStr = ratio.toFixed(2) + ':1';
  const pass = ratio >= check.minRatio;
  if (!pass) failed++;
  const status = pass ? 'PASS' : 'FAIL';
  console.log(`[${status}] ${check.name.padEnd(36)} -> ${ratioStr.padStart(8)} (min ${check.minRatio}:1)`);
}

console.log(`\nResults: ${checks.length - failed}/${checks.length} passed.`);

if (failed > 0) {
  console.error(`\n${failed} contrast check(s) failed WCAG AA compliance.`);
  process.exit(1);
} else {
  console.log('\nAll contrast checks passed WCAG AA.');
}
