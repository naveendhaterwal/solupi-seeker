import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Public, build-time configuration only (EXPO_PUBLIC_*). Secrets — database URL,
 * RPC Fast key, messaging tokens — live in backend/.env and never reach the app.
 */

const HOSTED_API_URL = 'https://solupi-seeker-api.vercel.app';

// On a phone, the dev server's host is the laptop running the API.
const devHost = Constants.expoConfig?.hostUri?.split(':')[0];

const getWebHost = () => {
  if (typeof window !== 'undefined' && window.location?.hostname) {
    return window.location.hostname;
  }
  return 'localhost';
};

const DEFAULT_LAN_HOST = '192.168.10.186';

const getLocalApiUrl = () =>
  Platform.OS !== 'web'
    ? `http://${devHost || DEFAULT_LAN_HOST}:4000`
    : `http://${getWebHost()}:4000`;

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  (__DEV__ && process.env.EXPO_PUBLIC_USE_LOCAL_API === 'true'
    ? getLocalApiUrl()
    : HOSTED_API_URL);

/** Public RPC used by the wallet to read balances and broadcast. Verification happens server-side. */
export const SOLANA_RPC_URL = process.env.EXPO_PUBLIC_SOLANA_RPC_URL ?? 'https://api.devnet.solana.com';
