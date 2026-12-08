import type { RefreshStorage } from "./session";

let refreshToken: string | null = null;

/**
 * The browser has no secure storage: anything persisted there is readable by
 * injected scripts. The refresh token stays in memory, so reloading the page
 * means signing in again.
 */
export const refreshStorage: RefreshStorage = {
  read: async () => refreshToken,
  write: async (token) => {
    refreshToken = token;
  },
  clear: async () => {
    refreshToken = null;
  },
};
