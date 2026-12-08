import { memo } from 'react';
import type { ImageStyle, StyleProp } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Path } from 'react-native-svg';
import { logos } from '@/theme/images';
import { palette } from '@/theme';

type Props = {
  size?: number;
  color?: string;
  style?: StyleProp<ImageStyle>;
};

/**
 * Official Solana gradient glyph.
 * Uses the official logo asset by default; falls back to single-colour SVG paths
 * if an explicit custom monochrome `color` is supplied.
 */
export const SolanaGlyph = memo(function SolanaGlyph({ size = 16, color, style }: Props) {
  if (color && color !== palette.solana) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityRole="image" accessibilityLabel="Solana">
        <Path d="M6 4.5H21.5L18.5 7.75H3Z" fill={color} />
        <Path d="M3 10.38H18.5L21.5 13.63H6Z" fill={color} />
        <Path d="M6 16.25H21.5L18.5 19.5H3Z" fill={color} />
      </Svg>
    );
  }

  return (
    <Image
      source={logos.solana}
      style={[{ width: size, height: size }, style]}
      contentFit="contain"
      accessibilityRole="image"
      accessibilityLabel="Solana"
    />
  );
});
