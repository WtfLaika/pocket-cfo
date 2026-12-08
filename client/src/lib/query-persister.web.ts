import type { Persister } from "@tanstack/react-query-persist-client";

/**
 * The browser has nowhere to keep an encryption key, and financial data must not
 * be written to disk unencrypted, so on web the cache lives in memory only.
 */
export const queryPersister: Persister = {
  persistClient: async () => {},
  restoreClient: async () => undefined,
  removeClient: async () => {},
};
