import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import { AppHeader, Button, ExplorerLink, ProofViewerModal, ReceiptCard, Screen } from '@/components';
import { explorerTxUrl } from '@/lib/explorer';
import { getPaymentProofUrl } from '@/api/payments';
import { NETWORK } from '@/data/mock';
import { formatDate, formatTime } from '@/lib/dates';
import { calculateFeeInr, formatINR, shortAddress } from '@/lib/format';
import { shareReceipt } from '@/lib/receipt';
import { partyFor } from '@/lib/history';
import { useAppState } from '@/state/AppState';
import { space } from '@/theme';

/** Printable receipt for the payment that just completed (screen 15). */
export default function ReceiptScreen() {
  const { lastTxId, findTx, rate } = useAppState();
  const [proofOpen, setProofOpen] = useState(false);
  const tx = lastTxId ? findTx(lastTxId) : undefined;
  if (!tx) return <Redirect href="/home" />;
  const party = partyFor(tx);

  const share = () => shareReceipt(tx);

  const feeInr = tx.feeInr ?? calculateFeeInr(tx.amountInr);
  const isOperator = tx.upiConfirmationSource === 'operator';
  const isDemo = tx.upiConfirmationSource === 'demo' || tx.demoUpi;
  const upiRefDisplay = tx.upiRef ? tx.upiRef : isDemo ? 'Simulated (DEMO)' : '—';
  // Says who confirmed the rupee payout, under the reference itself, so it isn't a second row repeating it.
  const confirmationSource = isDemo ? 'Simulated (DEMO)' : 'Confirmed by operator';

  return (
    <Screen
      header={<AppHeader title="Receipt" />}
      footer={<Button label="Share receipt" onPress={share} />}
    >
      <View style={styles.body}>
        <ReceiptCard
          merchant={party}
          inr={tx.amountInr}
          usdc={tx.usdc}
          paidWith={tx.paidWith}
          date={formatDate(tx.at)}
          time={formatTime(tx.at)}
          proofUrl={isOperator && tx.upiProofAvailable ? getPaymentProofUrl(tx.id) : undefined}
          onProofPress={() => setProofOpen(true)}
          lines={[
            { label: 'Date', value: `${formatDate(tx.at)}, ${formatTime(tx.at)}` },
            { label: 'Settled at', value: `1 USDC = ₹${(tx.rate ?? rate).toFixed(2)}`, sub: 'USDC to rupees · Price data by CoinGecko' },
            { label: 'Payment ID', value: tx.id, copyable: true, copyValue: tx.id },
            { label: feeInr === 0 ? 'SolUPI fee' : 'SolUPI fee (0.5%, min ₹1)', value: feeInr === 0 ? 'Free · Seeker perk' : formatINR(feeInr) },
            { label: 'Network', value: `Solana (${NETWORK})` },
            {
              label: isOperator ? 'UPI reference (UTR)' : 'UPI reference',
              value: upiRefDisplay,
              sub: tx.upiRef ? confirmationSource : undefined,
              copyable: !!tx.upiRef,
              copyValue: tx.upiRef,
              accessibilityLabel: isOperator && tx.upiRef ? `UTR ${tx.upiRef}, double tap to copy` : undefined,
            },
            { label: 'Solana transaction', value: shortAddress(tx.signature), copyable: true, copyValue: tx.signature },
          ]}
        />
        {tx.signature ? <ExplorerLink url={explorerTxUrl(tx.signature)} /> : null}
      </View>
      {isOperator && tx.upiProofAvailable && (
        <ProofViewerModal
          visible={proofOpen}
          imageUrl={getPaymentProofUrl(tx.id)}
          onClose={() => setProofOpen(false)}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: space.md,
    paddingTop: space.xs,
  },
});
