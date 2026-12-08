import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import {
  AppHeader,
  Button,
  Card,
  DetailRow,
  Divider,
  Icon,
  Screen,
  Text,
  Touchable,
  useToast,
} from '@/components';
import { formatINR, formatInrPrice, formatTokenAmount, shortAddress } from '@/lib/format';
import { colors, layout, space } from '@/theme';
import { KNOWN_TOKENS, SOL_MINT } from '@/wallet/tokens';
import { useTokens as useTokensHook } from '@/wallet';

/**
 * Token details screen (screen 49):
 * - Token logo + name in header
 * - Large ₹ value, token amount, exchange rate & 24h change
 * - Receive / Send / Swap circles
 * - Network, Token address (copy), Explorer link
 * - "Pay with {TOKEN}" primary action button
 */
export default function TokenDetailScreen() {
  const params = useLocalSearchParams<{ mint?: string; symbol?: string }>();
  const mint = params.mint ?? SOL_MINT;
  const { tokens } = useTokensHook();
  const toast = useToast();

  const token = useMemo(() => {
    const found = tokens.find((t) => t.mint === mint);
    if (found) return found;
    const known = KNOWN_TOKENS[mint];
    return {
      mint,
      symbol: known?.symbol ?? params.symbol ?? 'SOL',
      name: known?.name ?? 'Solana',
      logo: known?.logo ?? KNOWN_TOKENS[SOL_MINT].logo,
      decimals: known?.decimals ?? 9,
      amount: 0,
      baseUnits: 0n,
      usdPrice: undefined,
      inrPrice: undefined,
      inrValue: undefined,
      change24h: undefined,
    };
  }, [tokens, mint, params.symbol]);

  const openExplorer = async () => {
    const url = `https://explorer.solana.com/address/${token.mint}?cluster=devnet`;
    try {
      await Linking.openURL(url);
    } catch {
      toast.show('Could not open browser', 'alert');
    }
  };

  const isPositive = (token.change24h ?? 0) > 0;
  const changeFormatted =
    token.change24h == null
      ? ''
      : isPositive
        ? `+${token.change24h.toFixed(1)}% today`
        : `${token.change24h.toFixed(1)}% today`;

  const changeColor =
    token.change24h == null || token.change24h === 0
      ? colors.text.secondary
      : isPositive
        ? colors.status.success.fg
        : colors.status.error.fg;

  const rateText =
    token.inrPrice != null
      ? `1 ${token.symbol} = ${formatInrPrice(token.inrPrice)}`
      : 'Price unavailable';

  const headerTitleNode = (
    <View style={styles.headerTitleWrap}>
      <Image source={token.logo} style={styles.headerLogo} accessible={false} />
      <Text variant="title" tone="primary">
        {token.name}
      </Text>
    </View>
  );

  const handlePayWithToken = () => {
    if (token.symbol === 'USDC' || token.symbol === 'SOL') {
      router.push({ pathname: '/pay/to' as any, params: { token: token.symbol } });
    } else {
      toast.show(`Pay with ${token.symbol} will be supported soon`, 'info');
    }
  };

  return (
    <Screen
      edges={['top', 'bottom']}
      header={<AppHeader leading="back" trailing={undefined} />}
      footer={
        <View style={styles.footerWrap}>
          <Button
            label={`Pay with ${token.symbol}`}
            kind="primary"
            size="lg"
            onPress={handlePayWithToken}
            accessibilityLabel={`Pay with ${token.symbol}`}
          />
        </View>
      }
    >
      <View style={styles.body}>
        {/* Token logo + Name */}
        {headerTitleNode}

        {/* Hero ₹ value & amount */}
        <View style={styles.heroWrap}>
          <Text variant="display" tone="primary">
            {token.inrValue != null ? formatINR(token.inrValue) : '—'}
          </Text>
          <Text variant="body" tone="secondary">
            {`${formatTokenAmount(token.amount, token.decimals > 6 ? 4 : token.decimals)} ${token.symbol}`}
          </Text>
          <View style={styles.rateRow}>
            <Text variant="caption" tone="secondary">
              {rateText}
            </Text>
            {changeFormatted ? (
              <Text variant="caption" style={{ color: changeColor }}>
                {changeFormatted}
              </Text>
            ) : null}
          </View>
        </View>

        {/* Receive / Send / Swap circles */}
        <View style={styles.actionsRow}>
          <View style={styles.actionItem}>
            <Touchable
              onPress={() => router.push('/wallet/receive')}
              accessibilityRole="button"
              accessibilityLabel="Receive"
              style={styles.actionDisc}
            >
              <Icon name="receive" size="lg" color={colors.text.primary} />
            </Touchable>
            <Text variant="bodyMedium" tone="primary">
              Receive
            </Text>
          </View>

          <View style={styles.actionItem}>
            <Touchable
              onPress={() => router.push(`/wallet/send?token=${token.symbol}`)}
              accessibilityRole="button"
              accessibilityLabel="Send"
              style={styles.actionDisc}
            >
              <Icon name="send" size="lg" color={colors.text.primary} />
            </Touchable>
            <Text variant="bodyMedium" tone="primary">
              Send
            </Text>
          </View>

          <View style={styles.actionItem}>
            <Touchable
              onPress={() => router.push('/(tabs)/swap')}
              accessibilityRole="button"
              accessibilityLabel="Swap"
              style={styles.actionDisc}
            >
              <Icon name="swap" size="lg" color={colors.text.primary} />
            </Touchable>
            <Text variant="bodyMedium" tone="primary">
              Swap
            </Text>
          </View>
        </View>

        {/* Grouped card */}
        <Card style={styles.infoCard}>
          <DetailRow label="Network" value="Solana devnet" />
          <Divider inset={space.xs} />
          <DetailRow
            label="Token address"
            value={shortAddress(token.mint)}
            copyable
            copyValue={token.mint}
          />
          <Divider inset={space.xs} />
          <Touchable
            onPress={openExplorer}
            accessibilityRole="button"
            accessibilityLabel="View on Solana Explorer"
            style={styles.explorerRow}
          >
            <Text variant="body" tone="primary">
              View on Solana Explorer
            </Text>
            <Icon name="external" size="sm" color={colors.text.secondary} />
          </Touchable>
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: space.xxl,
    paddingTop: space.xs,
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  headerLogo: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  heroWrap: {
    gap: space.xxs,
  },
  rateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    marginTop: space.xxs,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: space.xs,
  },
  actionItem: {
    alignItems: 'center',
    gap: space.xs,
  },
  actionDisc: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoCard: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  explorerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: space.sm,
    minHeight: layout.rowMinHeight,
  },
  footerWrap: {
    paddingHorizontal: layout.screenX,
    paddingBottom: space.md,
    paddingTop: space.xs,
  },
});
