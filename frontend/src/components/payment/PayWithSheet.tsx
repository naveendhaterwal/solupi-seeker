import { Image, StyleSheet, View } from 'react-native';
import { colors, radius, space } from '@/theme';
import { floorTokenAmount, formatINR } from '@/lib/format';
import type { PayToken } from '@/wallet/payable';
import { BottomSheet } from '../overlays/BottomSheet';
import { Avatar } from '../primitives/Avatar';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';

const LOGO = 36;

/** How many decimals a balance needs to mean something: cents for USDC, 4 for SOL, whole units for meme-priced tokens. */
const balanceDigits = (symbol: string) => (symbol === 'USDC' ? 2 : symbol === 'SOL' ? 4 : 0);

/** A token's logo, or its initials in the app's avatar disc when there is no logo asset (SKR). */
export function TokenMark({ token, size }: { token: PayToken; size: number }) {
  return token.token.logo ? (
    <Image source={token.token.logo} style={{ width: size, height: size, borderRadius: size / 2 }} accessible={false} />
  ) : (
    <Avatar size={size} initials={token.symbol.slice(0, 2)} />
  );
}

type Props = {
  visible: boolean;
  onClose: () => void;
  options: PayToken[];
  selectedKey: string;
  onSelect: (key: string) => void;
};

/**
 * "Pay with": every token the wallet holds that SolUPI can take, most valuable first, each with its
 * ₹ value from CoinGecko. One component for Pay and Pay-to, so the same choice looks and works the same.
 */
export function PayWithSheet({ visible, onClose, options, selectedKey, onSelect }: Props) {
  const sorted = [...options].sort((x, y) => (y.token.inrValue ?? 0) - (x.token.inrValue ?? 0));
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Pay with">
      <View style={styles.content}>
        {sorted.map((o) => {
          const isSel = o.key === selectedKey;
          const digits = balanceDigits(o.symbol);
          return (
            <Touchable
              key={o.key}
              onPress={() => {
                onSelect(o.key);
                onClose();
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: isSel }}
              accessibilityLabel={`${o.token.name}, ${floorTokenAmount(o.token.amount, digits)} ${o.symbol}, worth ${formatINR(o.token.inrValue ?? 0)}`}
              style={[styles.option, isSel && styles.optionSelected]}
            >
              <TokenMark token={o} size={LOGO} />
              <View style={styles.meta}>
                <Text variant="bodySemibold">{o.token.name}</Text>
                <Text variant="caption" tone="secondary">{`${floorTokenAmount(o.token.amount, digits)} ${o.symbol}`}</Text>
              </View>
              <Text variant="bodyMedium" tone="secondary">{formatINR(o.token.inrValue ?? 0)}</Text>
              {isSel && <Icon name="check" size={20} color={colors.selected.fg} />}
            </Touchable>
          );
        })}
        {sorted.length === 0 ? (
          <Text tone="secondary" align="center">
            Your tokens show here once your wallet loads.
          </Text>
        ) : null}
        <Text variant="caption" tone="secondary" align="center">
          Prices by CoinGecko. The shop always gets rupees.
        </Text>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { paddingVertical: space.md, gap: space.sm },
  option: { flexDirection: 'row', alignItems: 'center', padding: space.md, borderRadius: radius.row, backgroundColor: colors.card, gap: space.md },
  optionSelected: { borderWidth: 1, borderColor: colors.selected.border, backgroundColor: colors.selected.bg },
  meta: { flex: 1, gap: space.xxs },
});
