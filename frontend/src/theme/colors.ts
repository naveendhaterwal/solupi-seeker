/**
 * SolUPI colour tokens (Phase 1 Retheme: Figma Tokens).
 * Raw palette first, then semantic aliases. Screens and components use the
 * semantic aliases; nothing outside src/theme should contain a colour literal.
 */
export const palette = {
  black: '#0C0C0C',
  bg: '#0C0C0C',
  card: '#141414',
  raised: '#1E1E1E',
  hairline: '#262626',
  border: '#262626',
  surface: '#141414',
  textPrimary: '#F3F3F3',
  textSecondary: '#9A9A9A',
  textMuted: '#8A8A8A',
  ink: '#0A0A0A',
  orange: '#FF6A24',
  orangePressed: '#E85A17',
  disabled: '#454447',
  disabledLabel: '#AFAEB1',
  disabledBg: '#454447',
  disabledFg: '#AFAEB1',
  borderSecondary: '#333333',
  grabber: '#3A3A3A',
  qrTile: '#FFFFFF',
  qrForeground: '#000000',
  avatarDisc: '#232323',
  white: '#FFFFFF',
  band: '#161A1E',
  chip: '#1E2022',
  navDisc: '#2A2C2E',
  quickBlue: '#2D8DFE',
  quickGreen: '#5BCA6B',
  balanceStop0: '#FFA552',
  balanceStop35: '#F5702C',
  balanceStop70: '#D9361A',
  balanceStop100: '#8F1A0B',
  balanceScrim: '#5A0A00',
  balancePill: 'rgba(255,255,255,0.9)',
  balanceChip: 'rgba(255,255,255,0.88)',
  balanceTextSecondary: 'rgba(255,255,255,0.8)',
  success: '#3FB97A',
  successBg: 'rgba(63,185,122,0.12)',
  warning: '#F5C451',
  warningBg: 'rgba(245,196,81,0.12)',
  error: '#F87171',
  errorBg: 'rgba(248,113,113,0.12)',
  solana: '#9945FF',
} as const;

export const avatarTints = [
  { bg: '#3E1A06', fg: '#FF8A3A' },
  { bg: '#0C203E', fg: '#6EA8FF' },
  { bg: '#0B2A16', fg: '#5BCA6B' },
  { bg: '#3E090C', fg: '#DC5359' },
  { bg: '#3A2A00', fg: '#F5C451' },
  { bg: '#2A0B3E', fg: '#B47CFF' },
] as const;

/** Brand colors from Figma variables & brands.json */
export const brandColors = {
  amazon: '#FF9900',
  swiggy: '#FC8019',
  zomato: '#E23744',
  flipkart: '#2874F0',
  uber: '#000000',
  hdfcbank: '#004B8D',
  phonepe: '#5F259F',
  paytm: '#20336B',
  googlepay: '#4285F4',
  icicibank: '#AE282E',
} as const;

/** Brand marks sampled from reference sheet. Retained until Phase 3 retheme. */
export const brand = {
  bladeUpper: '#0C0C0C',
  bladeLower: '#141414',
  triangle: '#FF6A24',
  wordmark: '#F3F3F3',
} as const;

export const colors = {
  ...palette,

  bg: '#0C0C0C',
  card: '#141414',
  cardMuted: '#1E1E1E',
  raised: '#1E1E1E',
  hairline: '#262626',
  band: '#161A1E',
  chip: '#1E2022',
  navDisc: '#2A2C2E',
  quickBlue: '#2D8DFE',
  quickGreen: '#5BCA6B',
  disabled: '#454447',
  disabledLabel: '#AFAEB1',
  avatarTints,
  brandColors,

  text: {
    primary: '#F3F3F3',
    secondary: '#9A9A9A',
    /** 3:1 only — placeholders, disabled labels. Never for content. */
    muted: '#8A8A8A',
    onDark: '#F3F3F3',
    onDarkSecondary: '#9A9A9A',
    onDarkMuted: '#8A8A8A',
    ink: '#0A0A0A',
    link: '#FF6A24',
    danger: '#F87171',
    accent: '#FF6A24',
  },

  action: {
    primary: '#FF6A24',
    primaryPressed: '#E85A17',
    primaryDisabled: '#454447',
    onPrimary: '#0A0A0A',
    onPrimaryDisabled: '#AFAEB1',
    secondary: '#1E1E1E',
    secondaryPressed: '#262626',
    onSecondary: '#F3F3F3',
  },

  /**
   * fg: text/icon colour that meets WCAG AA (≥4.5:1) on its own bg.
   * accent: the brand status colour for dots, rings and fills only — never small text.
   */
  status: {
    success: { fg: '#3FB97A', bg: 'rgba(63,185,122,0.12)', accent: '#3FB97A' },
    warning: { fg: '#F5C451', bg: 'rgba(245,196,81,0.12)', accent: '#F5C451' },
    error: { fg: '#F87171', bg: 'rgba(248,113,113,0.12)', accent: '#F87171' },
    neutral: { fg: '#9A9A9A', bg: '#1E1E1E', accent: '#9A9A9A' },
  },

  nav: {
    bg: '#0C0C0C',
    active: '#F3F3F3',
    /** textSecondary, not textMuted: tab labels/icons are content. */
    inactive: '#8A8A8A',
    indicator: '#FF6A24',
    activeBg: '#FFFFFF',
    disc: '#2A2C2E',
    onActiveDisc: '#0A0A0A',
    onDisc: '#F3F3F3',
  },

  dark: {
    surface: '#141414',
    raised: '#1E1E1E',
    hairline: '#262626',
    watermark: 'rgba(255,255,255,0.05)',
  },

  scanner: {
    backdrop: '#0C0C0C',
    frame: '#FF6A24',
    line: '#FF6A24',
    lineOpacity: 0.6,
    veil: 'rgba(12,12,12,0.72)',
    chip: 'rgba(255,255,255,0.14)',
    torch: 'rgba(255,255,240,0.16)',
  },

  overlay: 'rgba(0,0,0,0.6)',
  pressedRow: '#1E1E1E',
  avatarDisc: '#232323',
  qr: {
    bg: '#FFFFFF',
    fg: '#000000',
  },
  balanceCard: {
    stop0: '#FFA552',
    stop35: '#F5702C',
    stop70: '#D9361A',
    stop100: '#8F1A0B',
    scrimStart: '#000000',
    scrimEnd: '#5A0A00',
    fallbackBg: '#8F1A0B',
    pillBg: 'rgba(255,255,255,0.9)',
    chipBg: 'rgba(255,255,255,0.88)',
    pillLabel: '#0A0A0A',
    textPrimary: '#FFFFFF',
    textSecondary: 'rgba(255,255,255,0.8)',
    icon: '#FFFFFF',
  },
} as const;

export type StatusTone = keyof typeof colors.status;
