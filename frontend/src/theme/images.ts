import type { ImageSourcePropType } from 'react-native';

/**
 * Raster artwork and token icons.
 */
export const logos = {
  ribbon: require('../../assets/images/brand/ribbon.png'),
  usdc: require('../../assets/images/logos/usdc-lg.png'),
  solana: require('../../assets/images/logos/solana.png'),
  upiArrow: require('../../assets/images/logos/upi-arrow.png'),
  upiWordmark: require('../../assets/images/logos/upi-wordmark.png'),
} satisfies Record<string, ImageSourcePropType>;

export const tokenLogos = {
  sol: require('../../assets/images/tokens/sol.png'),
  usdc: require('../../assets/images/tokens/usdc.png'),
  usdt: require('../../assets/images/tokens/usdt.png'),
  jup: require('../../assets/images/tokens/jup.png'),
  bonk: require('../../assets/images/tokens/bonk.png'),
  /** Official SKR mark from the Solana Mobile press kit (S_Token_Circle_White). */
  skr: require('../../assets/images/tokens/skr.png'),
} satisfies Record<string, ImageSourcePropType>;

export const brandImages = {
  ribbon: require('../../assets/images/brand/ribbon.png'),
} satisfies Record<string, ImageSourcePropType>;

/**
 * Onboarding hero art: three 1080² crops of one 3240×1080 triptych, so the ribbon runs
 * unbroken from slide to slide when each crop is drawn full-bleed at the same size.
 * Background floor lifted to colors.bg (#0B0B0B) so no box edge shows.
 */
export const onboardingHeroes = [
  require('../../assets/images/onboarding/hero-1.jpg'),
  require('../../assets/images/onboarding/hero-2.jpg'),
  require('../../assets/images/onboarding/hero-3.jpg'),
] satisfies ImageSourcePropType[];

export type LogoKey = keyof typeof logos;
export type TokenLogoKey = keyof typeof tokenLogos;

/**
 * Brand art for the two screens that continue onboarding (cut from one ChatGPT sheet, 2026-12-12).
 * The JPGs' own background matches colors.bg, so they sit frameless on the page.
 */
export const brandArt = {
  walletReady: require('../../assets/images/art/wallet-ready.jpg'),
  profileWallet: require('../../assets/images/art/profile-wallet.jpg'),
} satisfies Record<string, ImageSourcePropType>;
