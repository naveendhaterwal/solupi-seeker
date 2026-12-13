import { useState } from 'react';
import { View } from 'react-native';
import { Button, Screen, StepStack, Text, type StackStep } from '@/components';
import { space } from '@/theme';

/**
 * Dev only: the payment step stack inside a Screen set up like pay/upi-processing
 * (no ScrollView while folded), so the pull-down can be tested on a phone without a payment.
 * Gallery copy, labelled as an example; no user data.
 */
export default function StepsDevScreen() {
  const [n, setN] = useState(1);
  const [open, setOpen] = useState(false);
  const all: StackStep[] = [
    { key: 'crypto', icon: 'swap', title: 'Paid 2.7778 JUP', detail: 'Swapped to 0.56 USDC on Solana', state: 'done' },
    n >= 3
      ? { key: 'upi', icon: 'store', title: 'Rupees sent over UPI', detail: 'Bank reference on your receipt', state: 'done' }
      : { key: 'upi', icon: 'store', title: 'Paying the shop over UPI', detail: 'Usually within 5 minutes', state: 'active' },
    { key: 'done', icon: 'verified', title: 'Payment complete', detail: 'Opening your receipt', state: 'done' },
  ];
  return (
    <Screen scroll={open} footer={<Button label={n < 3 ? 'Next step' : 'Reset'} kind="secondary" onPress={() => setN(n < 3 ? n + 1 : 1)} />}>
      <View style={{ gap: space.md, paddingTop: space.xxl }}>
        <Text variant="captionMedium" tone="secondary" align="center">Example · step stack</Text>
        <StepStack steps={all.slice(0, n)} expanded={open} onExpandedChange={setOpen} />
      </View>
    </Screen>
  );
}
