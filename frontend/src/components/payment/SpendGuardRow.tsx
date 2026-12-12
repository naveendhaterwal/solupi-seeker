import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { GuardResult } from '@/api/market';
import { colors, layout, space, type IconName, type StatusTone } from '@/theme';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';
import { BottomSheet } from '../overlays/BottomSheet';
import { DetailRow } from '../lists/DetailRow';

const LOOK: Record<GuardResult['level'], { tone: StatusTone; icon: IconName; word: string }> = {
  green: { tone: 'success', icon: 'shieldCheck', word: 'Safe to spend' },
  amber: { tone: 'warning', icon: 'shield', word: 'Check before paying' },
  red: { tone: 'error', icon: 'alert', word: 'Blocked' },
  // No data is amber and never blocks: "we don't know" isn't "it's bad".
  unknown: { tone: 'warning', icon: 'info', word: 'No safety data' },
};

const usd = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

/** inset: sits inside a card that already has its own padding, so no screen gutter of its own. */
type Props = { guard: GuardResult | null; loading?: boolean; inset?: boolean };

/** Spend Guard on Confirm: icon + word (never colour alone); tap for the reasons and the raw CoinGecko facts. */
export function SpendGuardRow({ guard, loading, inset }: Props) {
  const [open, setOpen] = useState(false);
  if (!guard) {
    return (
      <View style={[styles.row, inset && styles.inset]}>
        <Icon name="shield" size="sm" color={colors.text.secondary} />
        <Text variant="body" color={colors.text.secondary}>
          {loading ? 'Spend Guard: checking…' : 'Spend Guard unavailable'}
        </Text>
      </View>
    );
  }
  const look = LOOK[guard.level];
  const { fg } = colors.status[look.tone];
  const first = guard.reasons[0];
  return (
    <>
      <Touchable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Spend Guard: ${look.word}${first ? `. ${first}` : ''}. Tap for details.`}
        style={[styles.row, inset && styles.inset]}
      >
        <Icon name={look.icon} size="sm" color={fg} />
        <Text variant="bodyMedium" color={fg} style={styles.word}>
          {`Spend Guard · ${look.word}`}
        </Text>
        <Icon name="chevronRight" size="sm" color={colors.text.secondary} />
      </Touchable>

      <BottomSheet visible={open} onClose={() => setOpen(false)} title="Spend Guard">
        <View style={styles.sheet}>
          <Text variant="bodySemibold" color={fg}>
            {look.word}
          </Text>
          {guard.reasons.length > 0 ? (
            guard.reasons.map((r) => (
              <Text key={r} variant="body" color={colors.text.primary}>
                {`• ${r}`}
              </Text>
            ))
          ) : (
            <Text variant="body" color={colors.text.secondary}>
              No warning signs in CoinGecko’s data for this token.
            </Text>
          )}
          <View>
            <DetailRow label="Pool liquidity" value={guard.liquidityUsd != null ? usd(guard.liquidityUsd) : '—'} />
            <DetailRow label="Top 10 holders" value={guard.top10HolderPct != null ? `${guard.top10HolderPct.toFixed(1)}%` : '—'} />
            <DetailRow label="CoinGecko score" value={guard.gtScore != null ? guard.gtScore.toFixed(0) : '—'} />
          </View>
          <Text variant="caption" color={colors.text.secondary} align="center">
            Data by CoinGecko
          </Text>
        </View>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: layout.touch,
    paddingHorizontal: space.lg,
  },
  inset: { paddingHorizontal: 0 },
  word: { flex: 1 },
  sheet: { gap: space.sm, paddingBottom: space.lg },
});
