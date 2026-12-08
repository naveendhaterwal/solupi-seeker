import { useEffect } from 'react';
import { BackHandler } from 'react-native';

/**
 * Swallows the Android hardware back button while a payment is in flight,
 * so a user can't leave or double-submit. iOS swipe-back is disabled per
 * route in the stack options.
 */
export function useBlockBack(blocked = true) {
  useEffect(() => {
    if (!blocked) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [blocked]);
}
