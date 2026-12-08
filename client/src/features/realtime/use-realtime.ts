import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { io } from "socket.io-client";

import { invalidateFinance } from "@/features/finance/queries";
import { API_URL, session } from "@/lib/api";

import { createAuthRecovery } from "./auth-recovery";

const EVENTS = [
  "transaction.created",
  "transaction.updated",
  "transaction.deleted",
  "account.synced",
  "sync.failed",
] as const;

/**
 * Keeps the cache fresh while signed in: the API pushes domain events over
 * Socket.IO and each one simply invalidates the affected queries.
 */
export function useRealtime() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const socket = io(`${API_URL}/realtime`, {
      transports: ["websocket"],
      reconnectionDelayMax: 15_000,
      // A function, so every reconnect sends the current access token.
      auth: (callback) => callback({ token: session.getAccessToken() }),
    });

    const refetch = () => void invalidateFinance(queryClient);
    for (const event of EVENTS) socket.on(event, refetch);

    const recovery = createAuthRecovery({
      refresh: session.refreshAccessToken,
      connect: () => socket.connect(),
    });
    // Events sent while we are disconnected are lost, so fetch again afterwards.
    let missedEvents = false;
    socket.on("connect", () => {
      recovery.onConnected();
      if (missedEvents) refetch();
      missedEvents = false;
    });
    socket.on("disconnect", (reason) => {
      missedEvents = true;
      // The server closes the connection when its access token expires, and
      // Socket.IO does not reconnect by itself after that.
      if (reason === "io server disconnect") recovery.onRejected();
    });
    socket.on("connect_error", (error) => {
      missedEvents = true;
      // The 15-minute access token expired: mint a new one, then reconnect.
      // Socket.IO will not retry a rejected handshake by itself.
      if (error.message === "unauthorized") recovery.onRejected();
    });

    return () => {
      recovery.stop();
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [queryClient]);
}
