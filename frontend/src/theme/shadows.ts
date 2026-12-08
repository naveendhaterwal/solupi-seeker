import type { ViewStyle } from 'react-native';

/**
 * Two shadows only, both near-invisible by design.
 * `boxShadow` renders natively on iOS and Android (New Architecture) and on web,
 * so the legacy shadow and elevation props aren't needed.
 */
export const shadows = {
  none: {},
  default: {},
  raised: {},
  elevated: {},
} satisfies Record<string, ViewStyle>;
