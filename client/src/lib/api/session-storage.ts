import * as SecureStore from "expo-secure-store";

import type { RefreshStorage } from "./session";

const REFRESH_TOKEN_KEY = "pocket-cfo-refresh-token";

/** Keeps the refresh token in the Keychain / Keystore. Web: see `.web.ts`. */
export const refreshStorage: RefreshStorage = {
  read: () => SecureStore.getItemAsync(REFRESH_TOKEN_KEY),
  write: (token) => SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token),
  clear: () => SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
};
