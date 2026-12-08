/**
 * DEMO burner key on web: browser localStorage (devnet only, clearly labelled
 * DEMO in the UI). Wrapped because storage can be unavailable in private windows.
 */
export const demoKeyStore = {
  async get(key: string) {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  async set(key: string, value: string) {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {}
  },
  async remove(key: string) {
    try {
      globalThis.localStorage?.removeItem(key);
    } catch {}
  },
};
