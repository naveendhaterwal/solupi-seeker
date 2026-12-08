import { memo } from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Path } from 'react-native-svg';
import { colors, logos } from '@/theme';
import { wordmarkPaths as W } from './logoPaths';

type Variant = 'full' | 'mark';
type Tone = 'color' | 'mono-dark' | 'mono-light';
type Layout = 'horizontal' | 'vertical';

type Props = {
  /** 'mark' = icon only, 'full' = mark + wordmark lockup. */
  variant?: Variant;
  tone?: Tone;
  layout?: Layout;
  /** Height of the mark in px. The lockup scales from this. */
  size?: number;
  showTrademark?: boolean;
};

/** Lockup proportions: 613x970 white ribbon mark. */
const RIBBON_W = 613;
const RIBBON_H = 970;

function toneFills(tone: Tone) {
  switch (tone) {
    case 'mono-dark':
      return { sol: colors.text.primary, upi: colors.text.primary, tint: undefined };
    case 'mono-light':
      return { sol: colors.black, upi: colors.black, tint: colors.black };
    default:
      return { sol: colors.text.primary, upi: colors.action.primary, tint: undefined };
  }
}

function SolUPILogoBase({ variant = 'full', tone = 'color', layout = 'horizontal', size = 32, showTrademark = false }: Props) {
  const fills = toneFills(tone);
  const markW = (size * RIBBON_W) / RIBBON_H;
  const wordHeight = size * 0.52;
  const wordScale = wordHeight / W.height;
  const wordWidth = (showTrademark ? W.widthWithTm : W.width) * wordScale;

  if (variant === 'mark') {
    return (
      <Image
        source={logos.ribbon}
        style={{ width: markW, height: size }}
        contentFit="contain"
        tintColor={fills.tint}
        accessibilityRole="image"
        accessibilityLabel="SolUPI"
      />
    );
  }

  if (layout === 'horizontal') {
    const gap = size * 0.22;
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap }} accessibilityRole="image" accessibilityLabel="SolUPI">
        <Image
          source={logos.ribbon}
          style={{ width: markW, height: size }}
          contentFit="contain"
          tintColor={fills.tint}
        />
        <Svg width={wordWidth} height={wordHeight} viewBox={`0 0 ${showTrademark ? W.widthWithTm : W.width} ${W.height}`}>
          <Path d={W.sol} fill={fills.sol} />
          <Path d={W.upi} fill={fills.upi} />
          {showTrademark && <Path d={W.tm} fill={fills.upi} />}
        </Svg>
      </View>
    );
  }

  const gap = size * 0.16;
  return (
    <View style={{ alignItems: 'center', gap }} accessibilityRole="image" accessibilityLabel="SolUPI">
      <Image
        source={logos.ribbon}
        style={{ width: markW, height: size }}
        contentFit="contain"
        tintColor={fills.tint}
      />
      <Svg width={wordWidth} height={wordHeight} viewBox={`0 0 ${showTrademark ? W.widthWithTm : W.width} ${W.height}`}>
        <Path d={W.sol} fill={fills.sol} />
        <Path d={W.upi} fill={fills.upi} />
        {showTrademark && <Path d={W.tm} fill={fills.upi} />}
      </Svg>
    </View>
  );
}

export const SolUPILogo = memo(SolUPILogoBase);
