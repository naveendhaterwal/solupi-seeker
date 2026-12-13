import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { Buffer } from 'buffer';
import { Transaction } from '@solana/web3.js';
import { Avatar, Button, CancelPaymentSheet, ExplorerLink, Screen, StepStack, Text, WalletApprovalSheet, useToast, type StackStep } from '@/components';
import { ApiError, cancelPayment, getSolPaymentTx, reportEvent, retryPayment, submitSolanaTransaction, type PaymentStatus } from '@/api/payments';
import { NETWORK } from '@/data/mock';
import { explorerTxUrl } from '@/lib/explorer';
import { headlineFor, isFailure, type WalletPhase } from '@/lib/paymentTimeline';
import { resolvePartyVisual } from '@/lib/brands';
import { useBlockBack } from '@/lib/useBlockBack';
import { usePaymentStatus } from '@/lib/usePaymentStatus';
import { useAppState } from '@/state/AppState';
import { colors, layout, space } from '@/theme';
import { buildUsdcTransfer, connection, MIN_SOL_FOR_FEES } from '@/wallet';
import { logger } from '@/lib/remoteLogger';
import { calculateFeeInr, formatINR, formatRate, formatTokenDisplay } from '@/lib/format';
import { findTestToken } from '@/wallet/testTokens';

/** Stop polling here: the UPI leg has its own screen, and these need the user. */
/** Past this, a wallet failure is most likely an expired blockhash (they live ~60-90 s). */
const TX_EXPIRY_HINT_MS = 55_000;

const HANDOFF: PaymentStatus[] = ['WAITING_FOR_UPI', 'UPI_LINK_FAILED', 'MESSAGE_FAILED'];

/**
 * Pay → wallet approval → sign → backend verifies → UPI request.
 * Every step after approval is the backend's status; nothing here advances on a timer.
 */
export default function ProcessingScreen() {
  const { draft, draftParty, wallet, usdc, sol, balance } = useAppState();
  const toast = useToast();
  useBlockBack();

  const initial = draft?.payment ?? null;
  const [phase, setPhase] = useState<WalletPhase>(initial && initial.status !== 'CREATED' ? 'submitted' : 'approval');
  const [walletError, setWalletError] = useState<string | null>(null);
  /** Kept so a failed hand-off can be resent: the USDC may already be on its way. */
  const [pendingSig, setPendingSig] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  /** Cancel is destructive, so it goes through a confirmation first. */
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  /** Steps list open: only then does the screen scroll (a ScrollView would swallow the stack's pull-down). */
  const [stepsOpen, setStepsOpen] = useState(false);
  const { payment, refresh } = usePaymentStatus(initial?.paymentId, {
    enabled: phase === 'submitted',
    initial,
    until: (s) => HANDOFF.includes(s),
  });

  const asked = useRef(false);
  useEffect(() => {
    if (initial && !asked.current && phase === 'approval') {
      asked.current = true;
      reportEvent(initial.paymentId, 'WALLET_APPROVAL_REQUESTED');
    }
  }, [initial, phase]);

  useEffect(() => {
    if (payment?.status === 'WAITING_FOR_UPI') router.replace('/pay/upi-processing');
  }, [payment?.status]);

  if (!draft || !draftParty || !initial || !payment) return <Redirect href="/home" />;
  const id = payment.paymentId;

  const submit = async (signature: string) => {
    logger.action('Payment', 'Submitting Solana transaction signature to backend', { paymentId: id, signature });
    // A signature is only a claim; the backend verifies it on-chain before anything moves on.
    for (let attempt = 0; ; attempt++) {
      try {
        await submitSolanaTransaction(id, signature);
        logger.action('Payment', 'Backend accepted signature, awaiting verification', { paymentId: id, signature });
        setPendingSig(null);
        setPhase('submitted');
        return;
      } catch (err) {
        logger.error('Payment', `Backend submit failed attempt ${attempt}`, err);
        if (err instanceof ApiError && err.code !== 'NETWORK') throw err;
        if (attempt >= 2) {
          setPendingSig(signature);
          setWalletError(`Your ${paySymbol} was sent, but we couldn’t reach SolUPI to confirm it.`);
          return;
        }
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
  };

  const approve = async () => {
    logger.action('Payment', 'User tapped Approve in WalletApprovalSheet', {
      paymentId: id,
      walletAddress: wallet.address,
      transfer: payment.transfer,
    });
    if (!wallet.address || !payment.transfer) {
      setWalletError('Your wallet couldn’t be loaded.');
      return;
    }
    setWalletError(null);
    setPhase('signing');
    reportEvent(id, 'WALLET_APPROVED');
    let signature: string;
    let walletOpenedAt = 0;
    try {
      let tx: Transaction;
      if (isDeskPayment) {
        // Built now, not when Confirm opened: the server-made tx carries a blockhash that expires in ~60-90 s.
        const { txBase64 } = await getSolPaymentTx(id);
        tx = Transaction.from(Buffer.from(txBase64, 'base64'));
      } else {
        tx = await buildUsdcTransfer(wallet.address, payment.transfer);
      }
      reportEvent(id, 'SOLANA_TRANSACTION_REQUESTED');
      walletOpenedAt = Date.now();
      signature = await wallet.signAndSendTransaction(tx, connection);
      logger.action('Payment', 'Transaction signed and sent', { signature });
    } catch (err) {
      logger.error('Payment', 'Transaction signing failed', err);
      const message = (err as Error)?.message ?? '';
      // A Solana transaction carries a blockhash that expires in ~60-90 s. If the wallet held it that long
      // (or says so), the cause is the wait, not the payment: say that, because Try again builds a fresh one.
      const expired = /blockhash|expired/i.test(message) || (walletOpenedAt > 0 && Date.now() - walletOpenedAt > TX_EXPIRY_HINT_MS);
      reportEvent(id, 'WALLET_ERROR', expired ? `expired: ${message}` : message);
      setWalletError(
        expired
          ? `The approval took over a minute, so Solana expired it. No ${paySymbol} left your wallet. Try again and approve right away.`
          : `Your ${paySymbol} transaction failed. No ${paySymbol} left your wallet.`
      );
      setPhase('approval');
      return;
    }
    try {
      await submit(signature);
    } catch {
      setPendingSig(signature);
      setWalletError('We couldn’t verify the transaction.');
    }
  };

  const reject = async () => {
    logger.action('Payment', 'User rejected payment in WalletApprovalSheet', { paymentId: id });
    setCancelling(true);
    reportEvent(id, 'WALLET_REJECTED');
    await cancelPayment(id).catch(() => {});
    toast.show('Payment cancelled.', 'close');
    router.dismissTo('/home');
  };

  const retryRequest = async () => {
    setRetrying(true);
    try {
      await retryPayment(id);
      refresh();
    } catch {
      toast.show('Still couldn’t send it. Try again shortly.', 'alert');
    } finally {
      setRetrying(false);
    }
  };

  const isSolPayment = payment.payToken === 'SOL' || payment.transfer?.payToken === 'SOL';
  // Devnet test tokens (BONK, JUP, SKR stand-ins) go through the desk like SOL does.
  const splToken = payment.payToken === 'SPL' && payment.payMint ? findTestToken(payment.payMint) : undefined;
  const isDeskPayment = isSolPayment || Boolean(splToken);
  const paySymbol = splToken ? splToken.symbol : isSolPayment ? 'SOL' : 'USDC';
  const splAmount =
    splToken && payment.payTokenAmount ? formatTokenDisplay(Number(payment.payTokenAmount) / 10 ** splToken.decimals) : '';
  // What one token cost in rupees, from the server's locked quote: (₹ + fee) / tokens charged. USDC uses the quoted rate directly.
  const feeInr = payment.feeInr ?? calculateFeeInr(payment.inrAmount);
  const tokensCharged = splToken && payment.payTokenAmount
    ? Number(payment.payTokenAmount) / 10 ** splToken.decimals
    : isSolPayment && (payment.solAmount || payment.transfer?.solAmount)
      ? Number(payment.solAmount || payment.transfer?.solAmount) / 1e9
      : 0;
  const rateLabel = tokensCharged > 0
    ? formatRate(paySymbol, (payment.inrAmount + feeInr) / tokensCharged)
    : formatRate('USDC', payment.exchangeRate);
  const solNeeded = isSolPayment && (payment.solAmount || payment.transfer?.solAmount)
    ? Number(payment.solAmount || payment.transfer?.solAmount) / 1e9 + 0.00001
    : MIN_SOL_FOR_FEES;

  // Approval gating: real balances, not assumptions.
  const balancesKnown = !!balance.balances;
  const blocker = balance.error && !balancesKnown
    ? balance.error
    : !balancesKnown
    ? null
    : splToken
      ? sol < MIN_SOL_FOR_FEES
        ? 'You need a little SOL for the network fee.'
        : null
    : isSolPayment
      ? sol < solNeeded
        ? 'You don’t have enough SOL for this payment.'
        : null
      : usdc < payment.usdcAmount
        ? 'You don’t have enough USDC for this payment.'
        : sol < MIN_SOL_FOR_FEES
          ? 'You need a little SOL for the network fee.'
          : null;

  const failed = isFailure(payment.status);
  const showApproval = phase !== 'submitted' && payment.status === 'CREATED' && !pendingSig && !confirmCancel && !cancelling;
  const steps = stepsFor();

  /**
   * Only the steps reached so far, newest in front (StepStack folds the rest behind it).
   * Same backend statuses as before; nothing advances on a timer.
   */
  function stepsFor(): StackStep[] {
    const s = payment!.status;
    const sending = splToken ? `${splAmount} ${splToken.symbol} (test)` : isSolPayment ? `${payment!.solAmount ?? payment!.transfer?.solAmount ?? ''} SOL` : `${payment!.usdcAmount} USDC`;
    const why = walletError ?? headlineFor(payment!, phase);
    const out: StackStep[] = [];
    if (s === 'EXPIRED' || s === 'CANCELLED') {
      return [{ key: 'wallet', icon: 'wallet', title: s === 'EXPIRED' ? 'Quote expired' : 'Payment cancelled', detail: why, state: 'failed' }];
    }
    const signed = s !== 'CREATED' || Boolean(pendingSig);
    out.push(
      signed
        ? { key: 'wallet', icon: 'wallet', title: 'Approved in your wallet', detail: `Sending ${sending}`, state: 'done' }
        : { key: 'wallet', icon: 'wallet', title: phase === 'signing' ? 'Waiting for your wallet' : 'Approve in your wallet', detail: walletError ?? `Sending ${sending}`, state: walletError ? 'failed' : 'active' }
    );
    if (!signed) return out;
    const sig = payment!.solanaSignature ?? pendingSig;
    const link = sig ? <ExplorerLink variant="inline" url={explorerTxUrl(sig)} /> : undefined;
    if (s === 'SOLANA_PENDING' || s === 'CREATED') {
      out.push({ key: 'solana', icon: 'swap', title: 'Confirming on Solana', detail: pendingSig ? why : 'Usually a few seconds', state: pendingSig ? 'failed' : 'active', extra: link });
      return out;
    }
    if (s === 'SOLANA_FAILED') {
      out.push({ key: 'solana', icon: 'swap', title: 'Solana didn’t confirm it', detail: why, state: 'failed', extra: link });
      return out;
    }
    out.push({ key: 'solana', icon: 'swap', title: 'Confirmed on Solana', detail: isDeskPayment ? `Swapped to ${payment!.usdcAmount.toFixed(2)} USDC` : undefined, state: 'done', extra: link });
    const requestFailed = s === 'UPI_LINK_FAILED' || s === 'MESSAGE_FAILED';
    out.push({ key: 'upi', icon: 'store', title: requestFailed ? 'Couldn’t start the UPI payment' : 'Starting the UPI payment', detail: requestFailed ? why : 'Handing over to the shop', state: requestFailed ? 'failed' : 'active' });
    return out;
  }

  return (
    <Screen
      scroll={stepsOpen}
      contentStyle={styles.content}
      footer={
        pendingSig ? (
          <Button label="Try again" icon="refresh" onPress={() => submit(pendingSig).catch(() => setWalletError('We couldn’t verify the transaction.'))} />
        ) : payment.status === 'MESSAGE_FAILED' || payment.status === 'UPI_LINK_FAILED' ? (
          <Button label="Retry" icon="refresh" loading={retrying} onPress={retryRequest} />
        ) : failed ? (
          <Button label="Back to home" onPress={() => router.dismissTo('/home')} />
        ) : undefined
      }
    >
      <View style={styles.hero}>
        <Avatar size={layout.avatarLg} initials={draftParty.initials} visual={resolvePartyVisual(draftParty.upiId, draftParty.name)} />
        <Text variant="captionMedium" tone="secondary" align="center" style={styles.kicker}>{failed ? 'Not paid' : 'Paying'}</Text>
        <Text variant="amountXL" align="center" accessibilityRole="header" accessibilityLabel={`${failed ? 'Not paid' : 'Paying'} ${formatINR(payment.inrAmount)} to ${draftParty.name}`}>
          {formatINR(payment.inrAmount)}
        </Text>
        <Text variant="bodyMedium" align="center" numberOfLines={1}>
          {draftParty.name}
          <Text variant="body" tone="secondary">{` · ${draftParty.upiId}`}</Text>
        </Text>
      </View>

      <View style={styles.steps} accessibilityLiveRegion="polite">
        <StepStack steps={steps} expanded={stepsOpen} onExpandedChange={setStepsOpen} />
        {payment.status === 'SOLANA_FAILED' && payment.failureReason && __DEV__ ? (
          <Text variant="caption" color={colors.status.error.fg} align="center">{payment.failureReason}</Text>
        ) : null}
      </View>

      <View style={styles.flex} />

      <WalletApprovalSheet
        visible={showApproval}
        merchantName={payment.merchantName}
        inr={payment.inrAmount}
        usdc={payment.usdcAmount}
        network={NETWORK}
        from={wallet.address ?? ''}
        demo={wallet.kind === 'demo'}
        blocker={blocker}
        error={walletError}
        checking={!balancesKnown && !balance.error}
        busy={phase === 'signing'}
        onApprove={approve}
        onReject={() => setConfirmCancel(true)}
        payToken={isSolPayment ? 'SOL' : 'USDC'}
        solAmount={payment.solAmount ?? payment.transfer?.solAmount}
        payLabel={splToken ? `${splAmount} ${splToken.symbol} (test)` : undefined}
        rate={rateLabel}
        feeInr={feeInr}
      />

      <CancelPaymentSheet
        visible={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        onCancelPayment={reject}
        token={paySymbol}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: space.xl, paddingBottom: space.md },
  hero: { alignItems: 'center', gap: space.xxs },
  kicker: { marginTop: space.md },
  steps: { marginTop: space.xxl, gap: space.md },
  flex: { flex: 1, minHeight: space.xl },
});
