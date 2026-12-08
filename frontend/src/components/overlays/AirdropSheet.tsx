import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ApiError } from '@/api/client';
import { getFaucetInfo, requestAirdrop, type FaucetInfo } from '@/api/faucet';
import { formatTokenAmount } from '@/lib/format';
import { colors, space } from '@/theme';
import { Button } from '../buttons/Button';
import { useToast } from '../feedback/Toast';
import { AmountSlider } from '../money/AmountSlider';
import { Text } from '../primitives/Text';
import { BottomSheet } from './BottomSheet';

type Props = {
  visible: boolean;
  address: string | null;
  onClose: () => void;
  /** Called after the airdrop confirmed, so the screen can refresh balances. */
  onDone: () => void;
};

const SOL_STEP = 0.01;
const USDC_STEP = 0.1;

/** Devnet only: pick test SOL and USDC with sliders; the backend sends both in one transaction. */
export function AirdropSheet({ visible, address, onClose, onDone }: Props) {
  const toast = useToast();
  const [info, setInfo] = useState<FaucetInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sol, setSol] = useState(0);
  const [usdc, setUsdc] = useState(0);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    getFaucetInfo()
      .then((i) => {
        if (!alive) return;
        setInfo(i);
        // Start at a useful amount rather than zero.
        setSol(Math.min(0.1, i.max.sol));
        setUsdc(Math.min(2, i.max.usdc));
      })
      .catch(() => alive && setLoadError('Couldn’t reach the airdrop service.'));
    return () => {
      alive = false;
    };
  }, [visible]);

  const handleClose = () => {
    setInfo(null);
    setLoadError(null);
    setSendError(null);
    onClose();
  };

  const send = async () => {
    if (!address || sending) return;
    setSending(true);
    setSendError(null);
    try {
      const r = await requestAirdrop(address, sol, usdc);
      const parts = [
        r.sol > 0 && `${formatTokenAmount(r.sol, 4)} SOL`,
        r.usdc > 0 && `${formatTokenAmount(r.usdc, 2)} USDC`,
        (r.tokens?.length ?? 0) > 0 && `test ${r.tokens!.map((t) => t.symbol).join(', ')}`,
      ].filter(Boolean);
      toast.show(`Airdropped ${parts.join(' + ')}`);
      onDone();
      handleClose();
    } catch (err) {
      setSendError(err instanceof ApiError && err.code !== 'NETWORK' ? err.message : 'The airdrop didn’t go through. Try again.');
    } finally {
      setSending(false);
    }
  };

  const nothing = sol === 0 && usdc === 0;
  const label = nothing
    ? 'Choose an amount'
    : `Airdrop ${[sol > 0 && `${formatTokenAmount(sol, 2)} SOL`, usdc > 0 && `${formatTokenAmount(usdc, 1)} USDC`].filter(Boolean).join(' + ')}`;

  return (
    <BottomSheet visible={visible} onClose={handleClose}>
      <View style={styles.content}>
        <View style={styles.header}>
          <Text variant="title">Airdrop test funds</Text>
          <Text variant="body" tone="secondary">
            Free devnet SOL and USDC for trying SolUPI. They have no real value.
          </Text>
        </View>

        {loadError ? (
          <Text variant="body" color={colors.status.error.fg}>{loadError}</Text>
        ) : !info ? (
          <Text variant="body" tone="secondary">Checking what’s available…</Text>
        ) : !info.enabled ? (
          <Text variant="body" tone="secondary">Airdrops only work on Solana devnet.</Text>
        ) : (
          <>
            <Text variant="caption" tone="secondary" accessibilityLabel={`Available to airdrop: ${info.available.sol} SOL and ${info.available.usdc} USDC`}>
              {`Available: ${formatTokenAmount(info.available.sol, 2)} SOL · ${formatTokenAmount(info.available.usdc, 2)} USDC`}
            </Text>
            <AmountSlider label="SOL" value={sol} max={info.max.sol} step={SOL_STEP} onChange={setSol} format={(v) => `${v.toFixed(2)} SOL`} disabled={sending} />
            <AmountSlider label="USDC" value={usdc} max={info.max.usdc} step={USDC_STEP} onChange={setUsdc} format={(v) => `${v.toFixed(1)} USDC`} disabled={sending} />
            {sendError ? <Text variant="caption" color={colors.status.error.fg} accessibilityLiveRegion="polite">{sendError}</Text> : null}
            <Button label={label} icon="airdrop" loading={sending} disabled={nothing || sending || !address} onPress={() => void send()} />
          </>
        )}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg, paddingBottom: space.xs },
  header: { gap: space.xs },
});
