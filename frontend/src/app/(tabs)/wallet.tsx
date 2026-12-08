import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { ApiError } from '@/api/client';
import { getFaucetInfo, requestAirdrop } from '@/api/faucet';
import { NETWORK } from '@/data/mock';
import {
  AirdropSheet,
  AppHeader,
  BalanceSheet,
  Button,
  EmptyState,
  ErrorState,
  Icon,
  LoadingSkeleton,
  Screen,
  Text,
  TokenRow,
  Touchable,
  useToast,
} from '@/components';
import { formatINR, formatTokenAmount, shortAddress } from '@/lib/format';
import { useAppState, useIdentity } from '@/state/AppState';
import { colors, radius, space } from '@/theme';
import { useTokens } from '@/wallet';
import { SOL_MINT } from '@/wallet/tokens';

/**
 * Wallet tab (screen 48):
 * - Total balance in ₹ and today's change
 * - Network chip and address chip (copy)
 * - Receive / Send / Swap / Airdrop circles (Airdrop: devnet test funds)
 * - Tokens list: SOL + SPL token accounts from chain with live /api/prices
 */
/** What one tap of "Get test funds" asks for, on top of the test tokens. */
const ONE_TAP_SOL = 0.05;
const ONE_TAP_USDC = 2;

export default function WalletScreen() {
  const { wallet, prefs, dispatch } = useAppState();
  const { initials } = useIdentity();
  const address = wallet.address ?? '';
  const toast = useToast();
  const { tokens, totalInr, todayInrChange, todayPctChange, loaded, error, refresh } = useTokens();
  const [balanceSheetOpen, setBalanceSheetOpen] = useState(false);
  const [airdropOpen, setAirdropOpen] = useState(false);
  const [funding, setFunding] = useState(false);

  // One tap for judges: devnet SOL + USDC + the test tokens, at whatever the faucet can send right now.
  const solHeld = tokens.find((t) => t.mint === SOL_MINT)?.amount ?? 0;
  const hasTestTokens = tokens.some((t) => t.testLabel && t.amount > 0);
  const showGetFunds = NETWORK === 'Devnet' && loaded && Boolean(address) && (solHeld < 0.05 || !hasTestTokens);
  const getTestFunds = async () => {
    if (!address || funding) return;
    setFunding(true);
    try {
      const info = await getFaucetInfo();
      // Fees only: a judge pays with test tokens (minted fresh each time), so a little SOL goes a long way
      // and the shared faucet lasts for many wallets.
      await requestAirdrop(address, Math.min(ONE_TAP_SOL, info.max.sol), Math.min(ONE_TAP_USDC, info.max.usdc));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      toast.show('Test funds on the way: SOL, USDC and test tokens');
      void refresh();
    } catch (err) {
      // The API's own message, e.g. the 60 s cooldown ("Wait 42 s before the next airdrop").
      toast.show(err instanceof ApiError && err.code !== 'NETWORK' ? err.message : 'Couldn’t get test funds. Try again.', 'alert');
    } finally {
      setFunding(false);
    }
  };

  const toggleHideBalance = () => {
    const next = !prefs.hideBalance;
    dispatch({ type: 'setPref', patch: { hideBalance: next } });
    if (next) toast.show('Balances hidden');
  };

  const copyAddress = async () => {
    if (!address) return;
    await Clipboard.setStringAsync(address);
    toast.show('Copied');
  };

  const isPositive = todayInrChange > 0;
  const isNegative = todayInrChange < 0;
  const changeArrow = isPositive ? '↗ ' : isNegative ? '↘ ' : '';
  const changeAbsInr = Math.abs(todayInrChange);
  const changeFormatted =
    prefs.hideBalance
      ? '••••'
      : todayInrChange !== 0
        ? `${changeArrow}₹${changeAbsInr.toFixed(2)} (${Math.abs(todayPctChange).toFixed(1)}%) today`
        : '0.0% today';

  const changeColor =
    prefs.hideBalance || todayInrChange === 0
      ? colors.text.secondary
      : isPositive
        ? colors.status.success.fg
        : colors.status.error.fg;

  const headerRight = (
    <View style={styles.headerActions}>
      <Touchable
        onPress={toggleHideBalance}
        accessibilityRole="button"
        accessibilityLabel={prefs.hideBalance ? 'Show balances' : 'Hide balances'}
        style={styles.headerDisc}
      >
        <Icon
          name={prefs.hideBalance ? 'eyeOff' : 'eye'}
          size="md"
          color={colors.text.primary}
        />
      </Touchable>
      <Touchable
        onPress={() => router.push('/profile')}
        accessibilityRole="button"
        accessibilityLabel="Profile"
        style={styles.avatarDisc}
      >
        <Text variant="captionStrong" tone="primary">
          {initials}
        </Text>
      </Touchable>
    </View>
  );

  return (
    <Screen
      edges={['top']}
      header={<AppHeader title="Wallet" variant="large" leading={false} trailing={headerRight} />}
    >
      <View style={styles.body}>
        {/* Total balance hero (taps to open Balance panel sheet, screen 24) */}
        <Touchable
          onPress={() => setBalanceSheetOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="View balance panel"
          style={styles.heroSection}
        >
          <Text variant="caption" tone="secondary">
            Total balance
          </Text>
          <Text variant="display" tone="primary">
            {prefs.hideBalance ? '••••••' : loaded ? formatINR(totalInr) : '—'}
          </Text>
          <Text variant="caption" style={{ color: changeColor }}>
            {changeFormatted}
          </Text>
        </Touchable>

        {/* Network and Address Chips */}
        <View style={styles.chipsRow}>
          <View style={styles.chip}>
            <Text variant="label" color={colors.selected.fg}>
              Solana devnet
            </Text>
          </View>
          <Touchable
            onPress={copyAddress}
            accessibilityRole="button"
            accessibilityLabel={`Copy address ${address}`}
            style={styles.chipInteractive}
          >
            <Text variant="label" tone="primary">
              {shortAddress(address)}
            </Text>
            <Icon name="copy" size="sm" color={colors.text.secondary} />
          </Touchable>
        </View>

        {/* Receive / Send / Swap / Airdrop circles */}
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
              onPress={() => router.push('/wallet/send')}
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

          {/* One destination per screen: while the one-tap button shows, it replaces this circle. */}
          {!showGetFunds && (
          <View style={styles.actionItem}>
              <Touchable
                onPress={() => setAirdropOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Airdrop test SOL and USDC"
                style={styles.actionDisc}
              >
                <Icon name="airdrop" size="lg" color={colors.text.primary} />
              </Touchable>
              <Text variant="bodyMedium" tone="primary">
                Airdrop
              </Text>
            </View>
          )}
        </View>

        {showGetFunds ? (
          <View>
            <Button label="Get test funds" kind="secondary" icon="airdrop" loading={funding} onPress={() => void getTestFunds()} />
          </View>
        ) : null}

        {/* Tokens list */}
        <View style={styles.tokensSection}>
          <View style={styles.tokensHeader}>
            <Text variant="section" tone="primary">
              Tokens
            </Text>
            <Text variant="caption" tone="secondary">
              {tokens.length} on Solana
            </Text>
          </View>

          {!loaded && error ? (
            <ErrorState
              compact
              title="Couldn't load balances"
              body="Check your connection. Your funds are safe on Solana."
              primary={{ label: 'Try again', onPress: () => void refresh() }}
            />
          ) : !loaded ? (
            <LoadingSkeleton rows={3} />
          ) : tokens.length === 0 ? (
            <EmptyState
              title="No tokens yet"
              body="Tap Get test funds for free devnet SOL, USDC and test tokens."
              icon="wallet"
            />
          ) : (
            <View style={styles.tokensList}>
              {tokens.map((t) => (
                <TokenRow
                  key={t.mint}
                  symbol={t.symbol}
                  name={t.name}
                  logo={t.logo}
                  amount={`${formatTokenAmount(t.amount, t.decimals > 6 ? 4 : t.decimals)} ${t.symbol}`}
                  inr={t.inrValue}
                  change24h={t.change24h}
                  hideBalance={prefs.hideBalance}
                  onPress={() =>
                    router.push({
                      pathname: '/wallet/token' as any,
                      params: { mint: t.mint, symbol: t.symbol },
                    })
                  }
                />
              ))}
            </View>
          )}
        </View>
      </View>

      <BalanceSheet visible={balanceSheetOpen} onClose={() => setBalanceSheetOpen(false)} />
      <AirdropSheet visible={airdropOpen} address={wallet.address} onClose={() => setAirdropOpen(false)} onDone={() => void refresh()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: space.xxl,
    paddingTop: space.xs,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  headerDisc: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarDisc: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroSection: {
    gap: space.xxs,
  },
  chipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  chip: {
    backgroundColor: colors.chip,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: space.xxs,
  },
  chipInteractive: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: space.xxs,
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
  tokensSection: {
    gap: space.xs,
  },
  tokensHeader: {
    gap: 2,
    marginBottom: space.xs,
  },
  tokensList: {
    gap: 0,
  },
});
