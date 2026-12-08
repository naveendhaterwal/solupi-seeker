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
} satisfies Record<string, ImageSourcePropType>;

export const brandImages = {
  ribbon: require('../../assets/images/brand/ribbon.png'),
} satisfies Record<string, ImageSourcePropType>;

export type LogoKey = keyof typeof logos;
export type TokenLogoKey = keyof typeof tokenLogos;
