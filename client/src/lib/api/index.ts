import * as SecureStore from "expo-secure-store";

import { API_URL } from "./config";
import { createHttpClient } from "./http";
import { authResultSchema } from "./schemas";
import { createSession } from "./session";

export * from "./http";
export { API_URL } from "./config";

const REFRESH_TOKEN_KEY = "pocket-cfo-refresh-token";

let expiredListener: (() => void) | null = null;
/** Registers the handler for "the server ended this session". */
export function onSessionExpired(listener: () => void) {
  expiredListener = listener;
}

export const session = createSession({
  storage: {
    read: () => SecureStore.getItemAsync(REFRESH_TOKEN_KEY),
    write: (token) => SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token),
    clear: () => SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
  },
  exchange: async (refreshToken) => {
    // The API answers with { user, tokens }; only the tokens matter here.
    const { tokens } = await http.request("/v1/auth/refresh", {
      method: "POST",
      body: { refreshToken },
      auth: false,
      schema: authResultSchema,
    });
    return tokens;
  },
  onExpired: () => expiredListener?.(),
});

export const http = createHttpClient({
  baseUrl: API_URL,
  getAccessToken: session.getAccessToken,
  refreshAccessToken: session.refreshAccessToken,
});
