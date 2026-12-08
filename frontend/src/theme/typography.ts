import { Platform, type TextStyle } from 'react-native';

/**
 * SolUPI typography tokens (General Sans only).
 * Display, titles, sections: Semibold.
 * Amounts: Medium.
 * Body: Regular.
 * Label: Medium; Button: Semibold.
 * Caption: Regular / Semibold.
 * Nav: Medium.
 */
export const fonts = {
  regular: 'GeneralSans-Regular',
  medium: 'GeneralSans-Medium',
  semibold: 'GeneralSans-Semibold',
  bold: 'GeneralSans-Semibold',
  sora: 'GeneralSans-Semibold',
  serif: 'GeneralSans-Semibold',
  serifMedium: 'GeneralSans-Medium',
} as const;

export const type = {
  // Display, Title, Section (Semibold, tracking -2%)
  display: { fontFamily: fonts.semibold, fontSize: 46, lineHeight: 52, letterSpacing: -0.92 },
  title: { fontFamily: fonts.semibold, fontSize: 28, lineHeight: 34, letterSpacing: -0.56 },
  section: { fontFamily: fonts.semibold, fontSize: 18, lineHeight: 24, letterSpacing: -0.36 },
  serifTitle: { fontFamily: fonts.semibold, fontSize: 28, lineHeight: 34, letterSpacing: -0.56 },
  serifName: { fontFamily: fonts.semibold, fontSize: 26, lineHeight: 32, letterSpacing: -0.52 },
  headerTitle: { fontFamily: fonts.semibold, fontSize: 18, lineHeight: 24, letterSpacing: -0.36 },

  // Amounts (Medium)
  amountBalance: { fontFamily: fonts.medium, fontSize: 32, lineHeight: 38, letterSpacing: -1.12 },
  amountHero: { fontFamily: fonts.medium, fontSize: 68, lineHeight: 76 },
  amountCard: { fontFamily: fonts.medium, fontSize: 28, lineHeight: 34 },
  amountRow: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 22 },
  amountSmall: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },

  // Backward compatibility keys (no tabular digits)
  amountXL: { fontFamily: fonts.medium, fontSize: 40, lineHeight: 46, letterSpacing: -0.8 },
  amountL: { fontFamily: fonts.medium, fontSize: 32, lineHeight: 38, letterSpacing: -1.12 },
  amountM: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 22 },
  amountS: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  amountSerif: { fontFamily: fonts.medium, fontSize: 40, lineHeight: 46, letterSpacing: -0.8 },

  // Body (Regular: 18/24, 16/24, 15/22)
  bodyL: { fontFamily: fonts.regular, fontSize: 18, lineHeight: 24 },
  bodyLMedium: { fontFamily: fonts.medium, fontSize: 18, lineHeight: 24 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  bodyMedium: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 24 },
  bodySemibold: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 24 },
  bodyS: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  bodySMedium: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22 },

  // Label & Button
  label: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 20 },
  button: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 20 },

  // Caption
  caption: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  captionStrong: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  captionMedium: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  micro: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },

  // Nav
  nav: { fontFamily: fonts.medium, fontSize: 10.5, lineHeight: 14 },
  mono: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, letterSpacing: 0.2 },
} satisfies Record<string, TextStyle>;

export type TypeVariant = keyof typeof type;

/** Removes the browser focus ring on react-native-web text inputs (native is unaffected). */
export const inputReset = Platform.OS === 'web' ? ({ outlineStyle: 'none', outlineWidth: 0 } as unknown as TextStyle) : {};
