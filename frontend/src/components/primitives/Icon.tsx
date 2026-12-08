import { colors, icons, iconSize, iconStroke, type IconName } from '@/theme';

type Props = {
  name: IconName;
  size?: keyof typeof iconSize | number;
  color?: string;
  strokeWidth?: number;
};

/** The only way screens render icons. Decorative by default; label the pressable, not the glyph. */
export function Icon({ name, size = 'md', color = colors.text.primary, strokeWidth = iconStroke }: Props) {
  const Glyph = icons[name];
  const px = typeof size === 'number' ? size : iconSize[size];
  return (
    <Glyph
      size={px}
      color={color}
      strokeWidth={strokeWidth}
      absoluteStrokeWidth
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}
