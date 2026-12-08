import { StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { colors, fonts, iconSize, radius, space } from '@/theme';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'] as const;

type Props = {
  onKey: (key: string) => void;
  onBackspace: () => void;
  allowDecimal?: boolean;
};

/** In-app keypad so the Continue button is never covered by a keyboard. */
export function NumericKeypad({ onKey, onBackspace, allowDecimal = false }: Props) {
  return (
    <View style={styles.grid}>
      {KEYS.map((k) => {
        if (k === '.' && !allowDecimal) return <View key={k} style={styles.key} />;
        const isBack = k === 'back';
        return (
          <Touchable
            key={k}
            feedback="highlight"
            accessibilityLabel={isBack ? 'Delete' : k === '.' ? 'Decimal point' : k}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              if (isBack) onBackspace();
              else onKey(k);
            }}
            style={styles.key}
          >
            {isBack ? (
              <Icon name="backspace" size={iconSize.lg} color={colors.text.primary} />
            ) : (
              <Text variant="section" style={styles.digit}>{k}</Text>
            )}
          </Touchable>
        );
      })}
    </View>
  );
}

/** Shared reducer so every amount screen edits digits the same way. */
export function applyKey(current: string, key: string, maxDigits = 7): string {
  if (key === '.') return current.includes('.') ? current : (current || '0') + '.';
  const [int, dec] = current.split('.');
  if (dec !== undefined && dec.length >= 2) return current;
  if (dec === undefined && int.replace(/^0/, '').length >= maxDigits) return current;
  const next = current === '0' ? key : current + key;
  return next;
}

export function applyBackspace(current: string): string {
  return current.length <= 1 ? '' : current.slice(0, -1);
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.xxs },
  key: { width: '33.333%', height: 60, alignItems: 'center', justifyContent: 'center', borderRadius: radius.lg },
  digit: { fontSize: 28, lineHeight: 34, fontFamily: fonts.medium, color: colors.text.primary },
});
