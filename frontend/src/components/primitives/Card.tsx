import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, shadows, space } from '@/theme';

type Props = {
  children: ReactNode;
  /** surface: card panel · muted: raised panel (amount input, quotes, banners) */
  tone?: 'surface' | 'muted' | 'success';
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Card({ children, tone = 'surface', padded = true, style }: Props) {
  return (
    <View
      style={[
        styles.base,
        tone === 'surface' && styles.surface,
        tone === 'muted' && styles.muted,
        tone === 'success' && styles.success,
        padded && styles.padded,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Divider({ inset = 0, dashed }: { inset?: number; dashed?: boolean }) {
  return <View style={[styles.divider, { marginLeft: inset }, dashed && styles.dashed]} />;
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.card },
  surface: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.hairline, ...shadows.default },
  muted: { backgroundColor: colors.cardMuted, borderWidth: 1, borderColor: colors.hairline },
  success: { backgroundColor: colors.status.success.bg },
  padded: { padding: space.lg },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.hairline },
  dashed: { height: 0, borderTopWidth: 1, borderStyle: 'dashed', borderColor: colors.hairline, backgroundColor: 'transparent' },
});
