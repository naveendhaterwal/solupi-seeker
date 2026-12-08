import { StyleSheet, View } from 'react-native';
import { Image, type ImageSource } from 'expo-image';
import Svg, { Path } from 'react-native-svg';
import type { PartyVisual } from '@/lib/brands';
import { colors, fonts, layout, radius, type IconName } from '@/theme';
import { Icon } from './Icon';
import { Text } from './Text';

export type BadgeProp = {
  d: string;
  bg?: string;
  fg?: string;
};

export type TintProp = { bg: string; fg: string } | number;

type Props = {
  size?: number;
  /** Logo or photo; takes precedence over initials and icon. */
  source?: ImageSource | number;
  initials?: string;
  icon?: IconName;
  /** primary: orange brand disc · muted: default avatar disc · raised: surface disc */
  tone?: 'primary' | 'muted' | 'raised';
  /** Brand SVG path string (viewBox 0 0 24 24) */
  brandPath?: string;
  brandFg?: string;
  brandBg?: string;
  /** Badge SVG rendered at bottom-right corner */
  badge?: BadgeProp;
  /** Tint palette or index for tinted monograms */
  tint?: TintProp;
  /** Resolved party visual model */
  visual?: PartyVisual;
};

/**
 * Avatar with brand-SVG rendering, corner badges and tinted initials.
 * Matches Figma specs for quiet transaction history and payee rows.
 */
export function Avatar({
  size = layout.avatar,
  source,
  initials: propInitials,
  icon,
  tone = 'muted',
  brandPath: propBrandPath,
  brandFg: propBrandFg,
  brandBg: propBrandBg,
  badge: propBadge,
  tint: propTint,
  visual,
}: Props) {
  const dim = { width: size, height: size, borderRadius: radius.pill };

  // Resolve visual props if PartyVisual is provided
  let brandPath = propBrandPath;
  let brandFg = propBrandFg;
  let brandBg = propBrandBg;
  let initials = propInitials;
  let badge = propBadge;
  let tint = propTint;

  if (visual) {
    if (visual.kind === 'brand') {
      brandPath = visual.d;
      brandBg = visual.bg;
      brandFg = visual.fg;
    } else if (visual.kind === 'badge') {
      initials = visual.initials;
      badge = visual.badge;
    } else if (visual.kind === 'tint') {
      initials = visual.initials;
      tint = { bg: visual.bg, fg: visual.fg };
    }
  }

  // 1. Direct Image source
  if (source) {
    return (
      <View style={[styles.base, dim]}>
        <Image source={source} style={dim} contentFit="cover" accessible={false} />
        {badge ? renderBadge(badge, size) : null}
      </View>
    );
  }

  // 2. Brand SVG (e.g. Amazon, Swiggy, Zomato, Flipkart, Uber)
  if (brandPath) {
    const svgDim = Math.round(size * 0.58);
    const bg = brandBg ?? colors.white;
    const fg = brandFg ?? colors.qrForeground;
    return (
      <View style={[styles.base, dim, { backgroundColor: bg }]}>
        <Svg width={svgDim} height={svgDim} viewBox="0 0 24 24">
          <Path d={brandPath} fill={fg} />
        </Svg>
        {badge ? renderBadge(badge, size) : null}
      </View>
    );
  }

  // 3. Tinted Monogram / Initial
  let bg: string = tone === 'primary' ? colors.action.primary : tone === 'raised' ? colors.raised : colors.avatarDisc;
  let fg: string = tone === 'primary' ? colors.action.onPrimary : colors.text.secondary;

  if (tint !== undefined) {
    if (typeof tint === 'number') {
      const t = colors.avatarTints[Math.abs(tint) % colors.avatarTints.length];
      bg = t.bg;
      fg = t.fg;
    } else {
      bg = tint.bg;
      fg = tint.fg;
    }
  }

  const fontSize = initials && initials.length > 1 ? size * 0.36 : size * 0.42;
  const lineHeight = Math.round(fontSize * 1.2);

  return (
    <View style={[styles.base, dim, { backgroundColor: bg }]}>
      {initials ? (
        <Text
          variant={size >= layout.avatarLg ? 'section' : 'bodyMedium'}
          color={fg}
          style={{ fontSize, lineHeight, fontFamily: fonts.medium }}
        >
          {initials}
        </Text>
      ) : icon ? (
        <Icon name={icon} size={size * 0.45} color={fg} />
      ) : null}
      {badge ? renderBadge(badge, size) : null}
    </View>
  );
}

function renderBadge(badge: BadgeProp, parentSize: number) {
  const badgeSize = Math.max(16, Math.round(parentSize * 0.38));
  const iconSize = Math.round(badgeSize * 0.6);
  const bg = badge.bg ?? colors.card;
  const fg = badge.fg ?? colors.white;

  return (
    <View
      style={[
        styles.badgeBase,
        {
          width: badgeSize,
          height: badgeSize,
          borderRadius: badgeSize / 2,
          backgroundColor: bg,
        },
      ]}
    >
      <Svg width={iconSize} height={iconSize} viewBox="0 0 24 24">
        <Path d={badge.d} fill={fg} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeBase: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.bg,
  },
});
