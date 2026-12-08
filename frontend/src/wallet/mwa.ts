import { createElement, type ReactNode } from 'react';
import { DemoWalletProvider } from './demo';

/** Web/non-native fallback: delegates to DemoWalletProvider so MWA native modules never load on web. */
export function MwaWalletProvider({ children }: { children: ReactNode }) {
  return createElement(DemoWalletProvider, null, children);
}
