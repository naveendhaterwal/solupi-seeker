import { StyleSheet, View } from 'react-native';
import { colors, space } from '@/theme';
import { formatINR, formatUSDC, shortAddress, formatSolLamports } from '@/lib/format';
import { Button } from '../buttons/Button';
import { DetailRow } from '../lists/DetailRow';
import { Divider } from '../primitives/Card';
import { Text } from '../primitives/Text';
import { BottomSheet } from '../overlays/BottomSheet';

type Props = {
  visible: boolean;
  merchantName: string;
  inr: number;
  usdc: number;
  network: string;
  from: string;
  demo: boolean;
  /** Why approval is blocked (not enough USDC / SOL), or null. */
  blocker: string | null;
  /** Last attempt's failure, shown here because the sheet covers the screen behind it. */
  error?: string | null;
  checking: boolean;
  busy: boolean;
  onApprove: () => void;
  onReject: () => void;
  payToken?: 'USDC' | 'SOL';
  solAmount?: string;
  /** Overrides "You pay" for token payments, e.g. "5.025 BONK (test)". */
  payLabel?: string;
  /** The locked rate, e.g. "1 SOL = ₹5,618.40", and SolUPI's fee: what the user agrees to, on the sheet they agree on. */
  rate: string;
  feeInr: number;
};

/**
 * The wallet's approval step. The device wallet signs headlessly, so this is
 * where the user explicitly authorises the transfer: nothing is signed until
 * they tap Approve. ₹ first, USDC second, chain detail last.
 */
export function WalletApprovalSheet({
  visible,
  merchantName,
  inr,
  usdc,
  network,
  from,
  demo,
  blocker,
  error,
  checking,
  busy,
  onApprove,
  onReject,
  payToken = 'USDC',
  solAmount,
  payLabel,
  rate,
  feeInr,
}: Props) {
  const problem = blocker ?? error ?? null;
  const payAmountStr = payLabel
    ? payLabel
    : payToken === 'SOL' && solAmount
    ? `${formatSolLamports(solAmount)} SOL`
    : formatUSDC(usdc);

  return (
    // A swipe or Back never decides: it opens the "Cancel payment?" confirmation (onReject), whose
    // buttons do. An empty onClose let a swipe hide the sheet and strand the user with no buttons.
    <BottomSheet visible={visible} onClose={onReject} title="Approve payment">
      <View style={styles.body}>
        <Text variant="amountXL" align="center">{formatINR(inr)}</Text>
        <Text tone="secondary" align="center">to {merchantName}</Text>
      </View>
      <View>
        {/* ₹ above, then token, rate and fee, then chain detail last (rule 5). */}
        <DetailRow label="You pay" value={payAmountStr} emphasis />
        <DetailRow label="Rate" value={rate} />
        <DetailRow label="SolUPI fee" value={formatINR(feeInr)} sub="Included in what you pay" />
        <Divider />
        <DetailRow label="Network" value={`Solana ${network}`} />
        <DetailRow label="From" value={`${demo ? 'Demo wallet' : 'Your wallet'}, ${shortAddress(from)}`} />
      </View>
      {problem ? (
        <Text variant="caption" color={colors.status.error.fg} align="center" accessibilityLiveRegion="polite">{problem}</Text>
      ) : (
        <Text variant="caption" tone="secondary" align="center">
          {demo ? 'Demo wallet: signs a real devnet transaction.' : 'Your wallet signs this one payment. SolUPI can’t move your funds without you.'}
        </Text>
      )}
      <View style={styles.actions}>
        <Button
          label={error && !blocker ? 'Try again' : 'Approve'}
          commit
          onPress={onApprove}
          loading={busy || checking}
          disabled={busy || checking || !!blocker}
          accessibilityLabel={`Approve. Pay ${payAmountStr} for ${formatINR(inr)} to ${merchantName}`}
        />
        <Button label="Cancel payment" kind="ghost" onPress={onReject} disabled={busy} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.xxs, paddingBottom: space.xs },
  actions: { gap: space.xs },
});
