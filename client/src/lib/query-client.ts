import * as Network from "expo-network";
import { AppState } from "react-native";
import { focusManager, onlineManager, QueryClient } from "@tanstack/react-query";

import { ApiError } from "./api/http";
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

/** Wipes every cached byte of the previous user (memory and disk). */
export async function clearUserData() {
  queryClient.clear();
  await queryPersister.removeClient();
}
