import { API_URL } from '@/config';
import { demoKeyStore as store } from '@/wallet/demoKeyStore';

/**
 * The backend address. Defaults to the build-time API_URL; Profile → Server can
 * override it on the device, so a demo backend behind a changing tunnel URL
 * (trycloudflare.com) does not need a new APK. Read it per request with getApiUrl().
 */
const KEY = 'solupi.apiUrl';

let current = API_URL;

export const getApiUrl = () => current;
export const isApiUrlOverridden = () => current !== API_URL;

/** Trims, drops trailing slashes and an accidental /api suffix; null when it isn't an http(s) origin. */
export function normalizeServerUrl(input: string): string | null {
  const t = input.trim().replace(/\/+$/, '').replace(/\/api$/i, '');
  return /^https?:\/\/[^\s/]+$/i.test(t) ? t : null;
}

let loading: Promise<void> | null = null;

/** Reads the saved server once; every caller (root layout, log uploader) awaits the same read. */
export function loadApiUrl(): Promise<void> {
  loading ??= store
    .get(KEY)
    .catch(() => null)
    .then((saved) => {
      const url = saved ? normalizeServerUrl(saved) : null;
      if (url) current = url;
    });
  return loading;
}

/** Saves an override, or clears it (null) to go back to the build default. */
export async function setApiUrl(url: string | null) {
  if (url === null) {
    current = API_URL;
    await store.remove(KEY);
  } else {
    current = url;
    await store.set(KEY, url);
  }
}
