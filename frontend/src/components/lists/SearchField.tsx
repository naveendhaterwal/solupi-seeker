import { useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { colors, fonts, inputReset, motion, radius, space, type, type IconName } from '@/theme';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { Touchable } from '../primitives/Touchable';
import { Swap } from '../motion/Swap';

type Props = {
  value: string;
  onChangeText: (t: string) => void;
  placeholder: string;
  label?: string;
  trailing?: { icon: IconName; label: string; onPress?: () => void };
  autoFocus?: boolean;
  tone?: 'muted' | 'surface';
  keyboardType?: 'default' | 'email-address';
  cancelable?: boolean;
  onFocusChange?: (focused: boolean) => void;
};

const CANCEL_WIDTH = 72;

/**
 * Search payments, enter UPI ID, enter .sol / wallet address.
 * Phase 2 spec: card fill, 1px hairline, radius 10, height 48, with 2px orange border on focus.
 */
export function SearchField({ value, onChangeText, placeholder, label, trailing, autoFocus, keyboardType, cancelable, onFocusChange }: Props) {
  const [focused, setFocused] = useState(false);
  const input = useRef<TextInput>(null);
  const setFocus = (f: boolean) => {
    setFocused(f);
    onFocusChange?.(f);
  };
  const transition = { transitionDuration: motion.duration.fast, transitionTimingFunction: motion.css.smoothOut };

  return (
    <View style={styles.row}>
      <Animated.View
        style={[
          styles.wrap,
          {
            borderColor: focused ? colors.action.primary : colors.hairline,
            borderWidth: focused ? 2 : 1,
          },
          { transitionProperty: ['borderColor'], ...transition },
        ]}
      >
        <Icon name="search" color={focused ? colors.action.primary : colors.text.secondary} />
        <TextInput
          ref={input}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.text.muted}
          accessibilityLabel={label ?? placeholder}
          autoFocus={autoFocus}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType={keyboardType}
          style={styles.input}
          returnKeyType="search"
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
        />
        {value.length > 0 && (
          <Swap swapKey="clear" kind="icon" appear>
            <Touchable onPress={() => onChangeText('')} feedback="opacity" accessibilityLabel="Clear search" hitSlop={10} style={styles.clear}>
              <Icon name="close" size={14} color={colors.text.primary} strokeWidth={2.4} />
            </Touchable>
          </Swap>
        )}
        {trailing && (
          <Touchable onPress={trailing.onPress} feedback="opacity" accessibilityLabel={trailing.label} hitSlop={10}>
            <Icon name={trailing.icon} color={colors.text.primary} />
          </Touchable>
        )}
      </Animated.View>

      {cancelable && (
        <Animated.View
          style={[
            styles.cancelWrap,
            { maxWidth: focused ? CANCEL_WIDTH : 0, opacity: focused ? 1 : 0, transitionProperty: ['maxWidth', 'opacity'], ...transition },
          ]}
        >
          <Touchable
            feedback="opacity"
            accessibilityLabel="Cancel search"
            onPress={() => {
              onChangeText('');
              input.current?.blur();
            }}
            style={styles.cancel}
          >
            <Text variant="bodyMedium" numberOfLines={1}>Cancel</Text>
          </Touchable>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { width: '100%', flexDirection: 'row', alignItems: 'center' },
  wrap: {
    flex: 1,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.input,
    backgroundColor: colors.card,
  },
  input: { flex: 1, minWidth: 0, ...type.body, fontFamily: fonts.regular, color: colors.text.primary, paddingVertical: space.xs, ...inputReset },
  clear: { width: 20, height: 20, borderRadius: radius.pill, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' },
  cancelWrap: { overflow: 'hidden' },
  cancel: { width: CANCEL_WIDTH, minHeight: 48, alignItems: 'flex-end', justifyContent: 'center' },
});
