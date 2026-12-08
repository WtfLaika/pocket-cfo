import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { createMMKV, type MMKV } from "react-native-mmkv";

const CACHE_KEY_NAME = "pocket-cfo-cache-encryption-key";
// 64 symbols, so `byte % 64` has no modulo bias. MMKV keys are at most 16 bytes.
const ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function randomKey() {
  return Array.from(
    Crypto.getRandomBytes(16),
    (byte) => ALPHABET[byte % ALPHABET.length],
  ).join("");
}

let store: Promise<MMKV> | null = null;

/**
 * Financial data is cached on disk for instant, offline-capable launches, so
 * the MMKV file is encrypted with a random key that lives in the keychain. Web: see `.web.ts`.
 */
function getStore() {
  store ??= (async () => {
    let key = await SecureStore.getItemAsync(CACHE_KEY_NAME);
    if (!key) {
      key = randomKey();
      await SecureStore.setItemAsync(CACHE_KEY_NAME, key);
    }
    return createMMKV({ id: "pocket-cfo-query-cache", encryptionKey: key });
  })().catch((error: unknown) => {
    // The failure may be temporary, so the next call has to try again.
    store = null;
    throw error;
  });
  return store;
}

export const queryPersister = createAsyncStoragePersister({
  storage: {
    getItem: async (key) => (await getStore()).getString(key) ?? null,
    setItem: async (key, value) => {
      (await getStore()).set(key, value);
    },
    removeItem: async (key) => {
      (await getStore()).remove(key);
    },
  },
  key: "pocket-cfo-query-cache",
  throttleTime: 1_000,
});
