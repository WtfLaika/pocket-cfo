import * as Network from "expo-network";
import { AppState } from "react-native";
import { focusManager, onlineManager, QueryClient } from "@tanstack/react-query";

import { ApiError } from "./api/http";
import { deleteExportFiles } from "./export-files";
import { clearCachedProfile } from "./profile-cache";
import { queryPersister } from "./query-persister";

export const CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: CACHE_MAX_AGE_MS,
      // Client errors will not fix themselves; transient failures get two retries.
      retry: (failureCount, error) =>
        !(error instanceof ApiError && error.status >= 400 && error.status < 500) &&
        failureCount < 2,
    },
  },
});

onlineManager.setEventListener((setOnline) => {
  const subscription = Network.addNetworkStateListener((state) =>
    setOnline(state.isConnected !== false),
  );
  return () => subscription.remove();
});

focusManager.setEventListener((handleFocus) => {
  const subscription = AppState.addEventListener("change", (status) =>
    handleFocus(status === "active"),
  );
  return () => subscription.remove();
});

/**
 * Wipes every cached byte of the previous user: query data in memory and on
 * disk, the saved profile, and the unencrypted CSV/PDF exports in the cache
 * directory.
 */
export async function clearUserData() {
  queryClient.clear();
  // Never throws, so a file that cannot be deleted does not skip the cache wipe.
  deleteExportFiles();
  // Both are attempted even if one fails, then the first failure is reported.
  const results = await Promise.allSettled([
    clearCachedProfile(),
    queryPersister.removeClient(),
  ]);
  const failed = results.find((result) => result.status === "rejected");
  if (failed) throw failed.reason;
}
