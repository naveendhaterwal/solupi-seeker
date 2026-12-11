import { useEffect, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import Svg, { Path } from 'react-native-svg';
import Animated, {
  createAnimatedComponent,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Button, Card, Icon, ProofViewerModal, Screen, Text, Touchable, useToast } from '@/components';
import { getPaymentProofUrl } from '@/api/payments';
import { formatINR, floorTokenAmount } from '@/lib/format';
import { formatDate } from '@/lib/dates';
import { colors, motion, radius, space } from '@/theme';
import { PayingDots } from './PayingDots';

const AnimatedPath = createAnimatedComponent(Path);

type Props = {
  amountInr: number;
  merchantName: string;
  payToken: string;
  cryptoAmount: string | number;
  upiRef?: string;
  upiConfirmationSource?: 'operator' | 'demo' | 'provider' | null;
  completedAt?: string | number;
  paymentId?: string;
  upiProofAvailable?: boolean;
  onDone: () => void;
  onViewReceipt: () => void;
};

const CHECK_LENGTH = 54;

export function PaidMotion({
  amountInr,
  merchantName,
  payToken,
  cryptoAmount,
  upiRef,
  upiConfirmationSource,
  completedAt,
  paymentId,
  upiProofAvailable,
  onDone,
  onViewReceipt,
}: Props) {
  const reduce = useReducedMotion();
  const toast = useToast();
  const [proofOpen, setProofOpen] = useState(false);

  const [collapsingDots] = useState(!reduce);
  const [showPaidDisc, setShowPaidDisc] = useState(reduce);

  const copyUtr = async () => {
    if (!upiRef) return;
    await Clipboard.setStringAsync(upiRef);
    toast.show('Copied');
  };

  // Reanimated shared values
  // Never grow from 0 (scale.enter); opacity carries the rest of the entrance.
  const discScale = useSharedValue(reduce ? 1 : motion.scale.enter);
  const discOpacity = useSharedValue(reduce ? 1 : 0);
  const ringScale = useSharedValue(reduce ? 1.7 : 1);
  const ringOpacity = useSharedValue(0);
  const checkOffset = useSharedValue(reduce ? 0 : CHECK_LENGTH);
  const detailsY = useSharedValue(reduce ? 0 : motion.distance.medium);
  const detailsOpacity = useSharedValue(reduce ? 1 : 0);

  useEffect(() => {
    // Haptics aren't motion: reduce-motion users still get the success tap (accessible-animation).
    if (reduce) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      return;
    }
    const { duration, ease } = motion;

    // Sequence:
    // 0: dots collapse
    // duration.fast (250): disc enters 0.9 → 1 with an entrance overshoot, ring pulse, haptic
    // duration.slow (400): check draws
    // duration.verySlow (500): details rise 12 dp. The footer buttons don't wait: they're usable at once.

    const t1 = setTimeout(() => {
      setShowPaidDisc(true);
      discScale.set(withTiming(1, { duration: duration.slow, easing: ease.bounce }));
      discOpacity.set(withTiming(1, { duration: duration.quick, easing: ease.smoothOut }));
      ringOpacity.set(0.7);
      ringScale.set(withTiming(1.8, { duration: duration.verySlow, easing: ease.smoothOut }));
      ringOpacity.set(withTiming(0, { duration: duration.verySlow, easing: ease.smoothOut }));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }, duration.fast);

    const t2 = setTimeout(() => {
      checkOffset.set(
        withTiming(0, { duration: duration.fast, easing: ease.smoothOut })
      );
    }, duration.slow);

    const t3 = setTimeout(() => {
      detailsY.set(withTiming(0, { duration: duration.medium, easing: ease.smoothOut }));
      detailsOpacity.set(withTiming(1, { duration: duration.medium, easing: ease.smoothOut }));
    }, duration.verySlow);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [reduce, discScale, discOpacity, ringScale, ringOpacity, checkOffset, detailsY, detailsOpacity]);

  const discAnim = useAnimatedStyle(() => ({
    transform: [{ scale: discScale.get() }],
    opacity: discOpacity.get(),
  }));

  const ringAnim = useAnimatedStyle(() => ({
    transform: [{ scale: ringScale.get() }],
    opacity: ringOpacity.get(),
  }));

  const pathProps = useAnimatedProps(() => ({
    strokeDashoffset: checkOffset.get(),
  }));

  const detailsAnim = useAnimatedStyle(() => ({
    transform: [{ translateY: detailsY.get() }],
    opacity: detailsOpacity.get(),
  }));

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Paid ${formatINR(amountInr)} to ${merchantName} via SolUPI. UPI ref: ${upiRef ?? '—'}`,
      });
      toast.show("Opens your phone's share sheet");
    } catch {
      toast.show("Opens your phone's share sheet");
    }
  };

  const isoDate = completedAt
    ? typeof completedAt === 'number'
      ? new Date(completedAt).toISOString()
      : completedAt
    : null;
  // Real data or nothing: without a completion time, say only how it was paid.
  const formattedDate = isoDate ? `${formatDate(isoDate)}, UPI` : 'Paid over UPI';

  const tokenDisplay = typeof cryptoAmount === 'number'
    ? `${floorTokenAmount(cryptoAmount, payToken === 'USDC' ? 2 : 4)} ${payToken}`
    : `${cryptoAmount} ${payToken}`;

  return (
    <Screen
      edges={['top', 'bottom']}
      scroll={false}
      header={
        <Touchable
          onPress={onDone}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={styles.closeButton}
        >
          <Icon name="close" size={24} color={colors.text.primary} />
        </Touchable>
      }
      footer={
        <View style={styles.footerRow}>
          <Button
            label="Share"
            kind="secondary"
            onPress={handleShare}
            style={styles.halfBtn}
          />
          <Button
            label="Back to Pay"
            onPress={onDone}
            style={styles.halfBtn}
          />
        </View>
      }
    >
      <View style={styles.centerContainer}>
        {/* Animated Disc & Rings */}
        <View style={styles.discWrapper}>
          {!showPaidDisc && (
            <View style={styles.dotsSlot}>
              <PayingDots size={160} collapsing={collapsingDots} />
            </View>
          )}

          {showPaidDisc && (
            <>
              {/* Ring Pulse */}
              <Animated.View style={[styles.pulseRing, ringAnim]} />

              {/* Green Success Disc */}
              <Animated.View style={[styles.successDisc, discAnim]}>
                <Svg width={96} height={96} viewBox="0 0 96 96">
                  <AnimatedPath
                    d="M 28 48 L 41 61 L 67 35"
                    stroke={colors.white}
                    strokeWidth={4.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                    strokeDasharray={CHECK_LENGTH}
                    animatedProps={pathProps}
                  />
                </Svg>
              </Animated.View>
            </>
          )}
        </View>

        {/* Sliding Details Block (Screen 05) */}
        <Animated.View style={[styles.detailsBlock, detailsAnim]}>
          <Text variant="title" color={colors.text.primary} align="center">
            {`Paid ${formatINR(amountInr)}`}
          </Text>

          <Text variant="bodyL" color={colors.text.secondary} align="center">
            {`To ${merchantName}`}
          </Text>

          <Text variant="bodyS" color={colors.text.secondary} align="center">
            {formattedDate}
          </Text>

          <Touchable
            onPress={onViewReceipt}
            accessibilityRole="button"
            accessibilityLabel="View details"
            style={styles.viewDetailsBtn}
          >
            <Text variant="label" color={colors.action.primary}>
              View details
            </Text>
          </Touchable>

          {/* Proof Details Card */}
          <Card style={styles.proofCard}>
            <View style={styles.cardRow}>
              <Text variant="bodyMedium" color={colors.text.secondary}>Paid with</Text>
              <Text variant="bodySemibold" color={colors.text.primary}>{tokenDisplay}</Text>
            </View>

            {upiRef ? (
              <View style={styles.cardRow}>
                <Text variant="bodyMedium" color={colors.text.secondary}>
                  {upiConfirmationSource === 'operator' ? 'UPI reference (UTR)' : 'UPI reference'}
                </Text>
                <Touchable
                  onPress={upiConfirmationSource === 'operator' ? copyUtr : undefined}
                  accessibilityRole={upiConfirmationSource === 'operator' ? 'button' : undefined}
                  accessibilityLabel={upiConfirmationSource === 'operator' ? `UTR ${upiRef}, double tap to copy` : undefined}
                  style={styles.upiRefCol}
                >
                  <Text variant="bodySemibold" color={colors.text.primary} align="right">
                    {upiRef}
                  </Text>
                  <Text variant="caption" color={colors.text.secondary} align="right">
                    {upiConfirmationSource === 'operator'
                      ? 'Confirmed by operator'
                      : upiConfirmationSource === 'demo'
                        ? 'Simulated (DEMO)'
                        : ''}
                  </Text>
                </Touchable>
              </View>
            ) : null}

            {upiProofAvailable && paymentId ? (
              <View style={styles.cardRow}>
                <Text variant="bodyMedium" color={colors.text.secondary}>Payment proof</Text>
                <Touchable
                  onPress={() => setProofOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Payment proof screenshot, opens full screen"
                >
                  <Image
                    source={{ uri: getPaymentProofUrl(paymentId) }}
                    style={{ width: 64, height: 64, borderRadius: radius.md, borderWidth: 1, borderColor: colors.hairline, overflow: 'hidden' }}
                    contentFit="cover"
                  />
                </Touchable>
              </View>
            ) : null}
          </Card>
        </Animated.View>
      </View>
      {paymentId && upiProofAvailable ? (
        <ProofViewerModal
          visible={proofOpen}
          imageUrl={getPaymentProofUrl(paymentId)}
          onClose={() => setProofOpen(false)}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  closeButton: {
    paddingHorizontal: space.lg,
    paddingTop: space.xs,
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.lg,
  },
  discWrapper: {
    width: 140,
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotsSlot: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRing: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 2,
    borderColor: colors.status.success.fg,
  },
  successDisc: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.status.success.fg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailsBlock: {
    alignItems: 'center',
    gap: space.xs,
    alignSelf: 'stretch',
  },
  viewDetailsBtn: {
    paddingVertical: space.xxs,
    marginBottom: space.sm,
  },
  proofCard: {
    backgroundColor: colors.card,
    borderRadius: radius.card,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    alignSelf: 'stretch',
    gap: space.md,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
  },
  // The value column may shrink and wrap; it must never push past the card edge.
  upiRefCol: {
    flexShrink: 1,
    minWidth: 0,
    alignItems: 'flex-end',
    gap: 2,
  },
  footerRow: {
    flexDirection: 'row',
    gap: space.sm,
    width: '100%',
  },
  halfBtn: {
    flex: 1,
  },
});
