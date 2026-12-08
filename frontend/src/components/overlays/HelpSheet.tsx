import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Icon, Text, Touchable } from '@/components';
import { colors, radius, space } from '@/theme';
import { BottomSheet } from './BottomSheet';

type FaqKey = 'fails' | 'cost' | 'where';

type Props = {
  visible: boolean;
  onClose: () => void;
};

export function HelpSheet({ visible, onClose }: Props) {
  const [faq, setFaq] = useState<FaqKey | null>(null);

  const handleClose = () => {
    setFaq(null);
    onClose();
  };

  return (
    <BottomSheet visible={visible} onClose={handleClose}>
      {faq === null ? (
        <View style={styles.content}>
          <View style={styles.header}>
            <Text variant="title">Help</Text>
            <Text variant="body" color={colors.text.secondary}>
              Answers to common payment questions.
            </Text>
          </View>

          <Card style={styles.card}>
            <Touchable
              onPress={() => setFaq('fails')}
              style={styles.row}
              accessibilityRole="button"
              accessibilityLabel="What if the UPI payment fails?"
            >
              <Text variant="bodyMedium" color={colors.text.primary}>What if the UPI payment fails?</Text>
              <Icon name="forward" size="sm" color={colors.text.muted} />
            </Touchable>

            <View style={styles.divider} />

            <Touchable
              onPress={() => setFaq('cost')}
              style={styles.row}
              accessibilityRole="button"
              accessibilityLabel="What does a payment cost?"
            >
              <Text variant="bodyMedium" color={colors.text.primary}>What does a payment cost?</Text>
              <Icon name="forward" size="sm" color={colors.text.muted} />
            </Touchable>

            <View style={styles.divider} />

            <Touchable
              onPress={() => setFaq('where')}
              style={styles.row}
              accessibilityRole="button"
              accessibilityLabel="Where is my USDC kept?"
            >
              <Text variant="bodyMedium" color={colors.text.primary}>Where is my USDC kept?</Text>
              <Icon name="forward" size="sm" color={colors.text.muted} />
            </Touchable>
          </Card>
        </View>
      ) : faq === 'fails' ? (
        <View style={styles.content}>
          <View style={styles.header}>
            <Text variant="title">What if the UPI payment fails?</Text>
            <Text variant="body" color={colors.text.secondary}>
              Your USDC is already with SolUPI when the rupee payment starts. If the shop is not paid within 30 minutes, the payment shows as failed and the USDC is returned to your wallet.
            </Text>
          </View>
          <Button label="Back to help" kind="secondary" onPress={() => setFaq(null)} />
        </View>
      ) : faq === 'cost' ? (
        <View style={styles.content}>
          <View style={styles.header}>
            <Text variant="title">What does a payment cost?</Text>
            <Text variant="body" color={colors.text.secondary}>
              SolUPI charges a 0.5% fee (minimum ₹1.00). You pay the shown crypto amount plus a Solana network fee of about 0.00001 SOL.
            </Text>
          </View>
          <Button label="Back to help" kind="secondary" onPress={() => setFaq(null)} />
        </View>
      ) : (
        <View style={styles.content}>
          <View style={styles.header}>
            <Text variant="title">Where is my USDC kept?</Text>
            <Text variant="body" color={colors.text.secondary}>
              In your own Solana wallet. SolUPI only receives the USDC for a payment after you approve it.
            </Text>
          </View>
          <Button label="Back to help" kind="secondary" onPress={() => setFaq(null)} />
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg, paddingBottom: space.xs },
  header: { gap: space.xs },
  card: { paddingVertical: space.xxs, backgroundColor: colors.card, borderRadius: radius.card },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: space.md, paddingHorizontal: space.md },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.hairline, marginLeft: space.md },
});
