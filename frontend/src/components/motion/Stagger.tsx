import { Children, isValidElement, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Rise } from './Rise';

type Props = { children: ReactNode; style?: StyleProp<ViewStyle>; from?: number };

/**
 * Drop-in replacement for a screen's body View: each direct child rises in
 * turn (40ms apart, capped). Non-visual children (sheets, null) pass through.
 */
export function Stagger({ children, style, from = 0 }: Props) {
  let i = from;
  return (
    <View style={style}>
      {Children.map(children, (child) =>
        isValidElement(child) ? <Rise index={i++}>{child}</Rise> : child,
      )}
    </View>
  );
}
