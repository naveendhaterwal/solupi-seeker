import { Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { colors, type, type TypeVariant } from '@/theme';

export type TextTone = keyof typeof colors.text;

type Props = TextProps & {
  variant?: TypeVariant;
  tone?: TextTone;
  /** Escape hatch for status colours; pass a theme token, never a literal. */
  color?: string;
  align?: TextStyle['textAlign'];
};

export function Text({ variant = 'body', tone = 'primary', color, align, style, ...rest }: Props) {
  return (
    <RNText
      {...rest}
      maxFontSizeMultiplier={1.4}
      style={[type[variant], { color: color ?? colors.text[tone] }, align && { textAlign: align }, style]}
    />
  );
}
