import { ApiError } from "@/lib/api/http";

const BASE_DELAY_MS = 15_000;
const MAX_DELAY_MS = 5 * 60_000;
const RETRY_AFTER_JITTER_MS = 5_000;

type AuthRecoveryOptions = {
  /** Resolves null when the session is gone. */
  refresh: () => Promise<string | null>;
  connect: () => void;
  random?: () => number;
};

type AuthRecovery = {
  onRejected: () => void;
  onConnected: () => void;
  stop: () => void;
};

/**
 * Recovers a socket whose handshake was rejected. The first rejection is the
 * normal expired token, so it is handled at once. Each further failure without a
 * successful connection waits longer, with jitter so clients do not retry in step.
 */
export function createAuthRecovery({
  refresh,
  connect,
  random = Math.random,
}: AuthRecoveryOptions): AuthRecovery {
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  function backoffMs() {
    if (failures === 0) return 0;
    const ceiling = Math.min(BASE_DELAY_MS * 2 ** (failures - 1), MAX_DELAY_MS);
    return ceiling / 2 + (random() * ceiling) / 2;
  }

  function schedule(retryAfterMs?: number) {
    if (stopped) return;
    const serverDelay = retryAfterMs
      ? retryAfterMs + random() * RETRY_AFTER_JITTER_MS
      : 0;
    clearTimeout(timer);
    timer = setTimeout(() => void attempt(), Math.max(backoffMs(), serverDelay));
    failures += 1;
  }

  async function attempt() {
    try {
      const token = await refresh();
      if (token && !stopped) connect();
    } catch (error) {
      schedule(error instanceof ApiError ? error.retryAfterMs : undefined);
    }
  }

  return {
    onRejected: () => schedule(),
    onConnected: () => {
      failures = 0;
      clearTimeout(timer);
    },
    stop: () => {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
