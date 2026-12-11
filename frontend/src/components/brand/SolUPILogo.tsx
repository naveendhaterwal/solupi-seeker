import { memo } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '@/theme';
import { markPaths as M, wordmarkPaths as W } from './logoPaths';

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

/** The S mark is drawn as vector (square bounds), so it's sharp at every size and recolours by tone. */
function Mark({ size, fill }: { size: number; fill: string }) {
  return (
    <Svg width={size} height={size} viewBox={M.box}>
      <Path d={M.upper} fill={fill} />
      <Path d={M.lower} fill={fill} />
    </Svg>
  );
}

function toneFills(tone: Tone) {
  switch (tone) {
    case 'mono-dark':
      return { mark: colors.text.primary, sol: colors.text.primary, upi: colors.text.primary };
    case 'mono-light':
      return { mark: colors.black, sol: colors.black, upi: colors.black };
    default:
      return { mark: colors.action.primary, sol: colors.text.primary, upi: colors.action.primary };
  }
}

function SolUPILogoBase({ variant = 'full', tone = 'color', layout = 'horizontal', size = 32, showTrademark = false }: Props) {
  const fills = toneFills(tone);
  const wordHeight = size * 0.52;
  const wordScale = wordHeight / W.height;
  const wordWidth = (showTrademark ? W.widthWithTm : W.width) * wordScale;

  if (variant === 'mark') {
    return (
      <View accessibilityRole="image" accessibilityLabel="SolUPI">
        <Mark size={size} fill={fills.mark} />
      </View>
    );
  }

  if (layout === 'horizontal') {
    const gap = size * 0.22;
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap }} accessibilityRole="image" accessibilityLabel="SolUPI">
        <Mark size={size} fill={fills.mark} />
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
        <Mark size={size} fill={fills.mark} />
      <Svg width={wordWidth} height={wordHeight} viewBox={`0 0 ${showTrademark ? W.widthWithTm : W.width} ${W.height}`}>
        <Path d={W.sol} fill={fills.sol} />
        <Path d={W.upi} fill={fills.upi} />
        {showTrademark && <Path d={W.tm} fill={fills.upi} />}
      </Svg>
    </View>
  );
}

export const SolUPILogo = memo(SolUPILogoBase);
