/**
 * SolUPI colour tokens (Phase 1 Retheme: Figma Tokens).
 * Raw palette first, then semantic aliases. Screens and components use the
 * semantic aliases; nothing outside src/theme should contain a colour literal.
 */
export const palette = {
  black: '#0B0B0B',
  bg: '#0B0B0B',
  card: '#191919',
  raised: '#222222',
  hairline: '#2C2C2C',
  border: '#2C2C2C',
  surface: '#191919',
  textPrimary: '#FFFFFF',
  textSecondary: '#929292',
  textMuted: '#8A8A8A',
  ink: '#0A0A0A',
  orange: '#F4773B',
  orangePressed: '#DC6530',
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
  success: '#82C99A',
  successBg: 'rgba(130,201,154,0.12)',
  warning: '#F5C451',
  warningBg: 'rgba(245,196,81,0.12)',
  error: '#E87979',
  errorBg: 'rgba(232,121,121,0.12)',
  solana: '#9945FF',
  /** Warm Ivory: the third brand colour. ~10% of the UI: selected states only, never body text blocks. */
  ivory: '#F3EBDD',
  ivoryTint: '#282621',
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
  bladeUpper: '#0B0B0B',
  bladeLower: '#191919',
  triangle: '#FF6A24',
  wordmark: '#FFFFFF',
} as const;

export const colors = {
  ...palette,

  bg: '#0B0B0B',
  card: '#191919',
  cardMuted: '#222222',
  raised: '#222222',
  hairline: '#2C2C2C',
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
    primary: '#FFFFFF',
    secondary: '#929292',
    /** 3:1 only — placeholders, disabled labels. Never for content. */
    muted: '#8A8A8A',
    onDark: '#FFFFFF',
    onDarkSecondary: '#929292',
    onDarkMuted: '#8A8A8A',
    ink: '#0A0A0A',
    link: '#F4773B',
    danger: '#E87979',
    accent: '#F4773B',
  },

  action: {
    primary: '#F4773B',
    primaryPressed: '#DC6530',
    primaryDisabled: '#454447',
    onPrimary: '#0A0A0A',
    onPrimaryDisabled: '#AFAEB1',
    secondary: '#222222',
    secondaryPressed: '#2C2C2C',
    onSecondary: '#FFFFFF',
  },

  /**
   * fg: text/icon colour that meets WCAG AA (≥4.5:1) on its own bg.
   * accent: the brand status colour for dots, rings and fills only — never small text.
   */
  status: {
    success: { fg: '#82C99A', bg: 'rgba(130,201,154,0.12)', accent: '#82C99A' },
    warning: { fg: '#F5C451', bg: 'rgba(245,196,81,0.12)', accent: '#F5C451' },
    error: { fg: '#E87979', bg: 'rgba(232,121,121,0.12)', accent: '#E87979' },
    neutral: { fg: '#929292', bg: '#222222', accent: '#929292' },
  },

  /** Payment step stack: the one live step gets an orange-tinted icon tile; done steps stay neutral. */
  step: {
    liveBg: 'rgba(244,119,59,0.14)',
    live: '#F4773B',
  },

  nav: {
    bg: '#0B0B0B',
    active: '#FFFFFF',
    /** textSecondary, not textMuted: tab labels/icons are content. */
    inactive: '#8A8A8A',
    indicator: '#F4773B',
    activeBg: '#F3EBDD',
    disc: '#2A2C2E',
    onActiveDisc: '#0A0A0A',
    onDisc: '#FFFFFF',
  },

  dark: {
    surface: '#191919',
    raised: '#222222',
    hairline: '#2C2C2C',
    watermark: 'rgba(255,255,255,0.05)',
  },

  scanner: {
    backdrop: '#0B0B0B',
    /** Ivory, the 10% colour: the frame marks "this is the active control"; orange stays for the one primary button (90/10 rule). */
    frame: '#F3EBDD',
    line: '#F4773B',
    lineOpacity: 0.6,
    veil: 'rgba(11,11,11,0.72)',
    chip: 'rgba(255,255,255,0.14)',
    torch: 'rgba(255,255,240,0.16)',
  },

  /**
   * Selection (Warm Ivory). Orange means "do it" (the primary action); ivory means "this one is chosen".
   * fg/border on dark surfaces are 13:1+; onSolid is ink on an ivory fill (16:1).
   */
  selected: {
    fg: '#F3EBDD',
    border: '#F3EBDD',
    /** Selected card fill: warm dark, so the ivory border and check read as the selection. */
    bg: '#282621',
    solid: '#F3EBDD',
    onSolid: '#0A0A0A',
  },

  overlay: 'rgba(0,0,0,0.6)',
  pressedRow: '#222222',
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
