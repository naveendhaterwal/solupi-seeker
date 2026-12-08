import * as SecureStore from 'expo-secure-store';

/** DEMO burner key: device keychain/keystore. Never leaves the device, never sent to the backend. */
export const demoKeyStore = {
  get: (key: string) => SecureStore.getItemAsync(key),
  set: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  remove: (key: string) => SecureStore.deleteItemAsync(key),
};
