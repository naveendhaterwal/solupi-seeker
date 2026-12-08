import { colors, iconSize } from '@/theme';
import { BadgeCheck } from 'lucide-react-native';

/** Solid green rosette with a white tick, as on verified merchants in the references. */
export function VerifiedBadge({ size = iconSize.md }: { size?: number }) {
  return (
    <BadgeCheck
      size={size}
      color={colors.card}
      fill={colors.success}
      strokeWidth={2}
      accessibilityLabel="Verified"
    />
  );
}
