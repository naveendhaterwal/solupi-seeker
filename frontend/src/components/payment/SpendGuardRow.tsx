import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { GuardResult } from '@/api/market';
import { colors, layout, radius, space, type IconName, type StatusTone } from '@/theme';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';
import { BottomSheet } from '../overlays/BottomSheet';
import { DetailRow } from '../lists/DetailRow';

// `short` is the one-line chip wording; the sheet still gives the full word and the reasons.
const LOOK: Record<GuardResult['level'], { tone: StatusTone; icon: IconName; word: string; short: string }> = {
  green: { tone: 'success', icon: 'shieldCheck', word: 'Safe to spend', short: 'Safe' },
  amber: { tone: 'warning', icon: 'shield', word: 'Check before paying', short: 'Check' },
  red: { tone: 'error', icon: 'alert', word: 'Blocked', short: 'Blocked' },
  // No data is amber and never blocks: "we don't know" isn't "it's bad".
  unknown: { tone: 'warning', icon: 'info', word: 'No safety data', short: 'No data' },
};

const usd = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

/**
 * inset: sits inside a card that already has its own padding, so no screen gutter of its own.
 * chip: a compact, one-line tinted bar of its own (Confirm), in the verdict's status colours.
 */
type Props = { guard: GuardResult | null; loading?: boolean; inset?: boolean; chip?: boolean };

/** Spend Guard on Confirm: icon + word (never colour alone); tap for the reasons and the raw CoinGecko facts. */
export function SpendGuardRow({ guard, loading, inset, chip }: Props) {
  const [open, setOpen] = useState(false);
  if (!guard) {
    return (
      <View style={[styles.row, inset && styles.inset, chip && [styles.chip, { backgroundColor: colors.card }]]}>
        <Icon name="shield" size="sm" color={colors.text.secondary} />
        <Text variant={chip ? 'bodySMedium' : 'body'} color={colors.text.secondary}>
          {loading ? 'Spend Guard: checking…' : 'Spend Guard unavailable'}
        </Text>
      </View>
    );
  }
  const look = LOOK[guard.level];
  const { fg, bg } = colors.status[look.tone];
  const first = guard.reasons[0];
  return (
    <>
      <Touchable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Spend Guard: ${look.word}${first ? `. ${first}` : ''}. Tap for details.`}
        style={[styles.row, inset && styles.inset, chip && [styles.chip, { backgroundColor: bg }]]}
      >
        <Icon name={look.icon} size="sm" color={fg} />
        <Text variant={chip ? 'bodySMedium' : 'bodyMedium'} color={fg} style={styles.word} numberOfLines={1}>
          {`Spend Guard · ${chip ? look.short : look.word}`}
        </Text>
        <Icon name="chevronRight" size="sm" color={chip ? fg : colors.text.secondary} />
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
  chip: { minHeight: layout.buttonHeightSm + space.xxs, paddingHorizontal: space.md, borderRadius: radius.md },
  word: { flex: 1 },
  sheet: { gap: space.sm, paddingBottom: space.lg },
});
