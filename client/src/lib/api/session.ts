import { ApiError } from "./http";

export type TokenPair = { accessToken: string; refreshToken: string };

export type RefreshStorage = {
  read: () => Promise<string | null>;
  write: (refreshToken: string) => Promise<void>;
  clear: () => Promise<void>;
};

export type SessionConfig = {
  storage: RefreshStorage;
  /** Exchanges a refresh token for a new pair. Must not use the authed client. */
  exchange: (refreshToken: string) => Promise<TokenPair>;
  /** Called when the server rejects the refresh token (session is over). */
  onExpired: () => void;
};

/**
 * Holds the short-lived access token in memory and the rotating refresh token
 * in secure storage. Refresh tokens are single-use server-side, so concurrent
 * refreshes are coalesced into one request: a second use would be treated as
 * token theft and revoke the whole session family.
 */
export function createSession(config: SessionConfig) {
  let accessToken: string | null = null;
  let inflight: Promise<string | null> | null = null;
  let rateLimit: { error: ApiError; until: number } | null = null;
  // Changes on every sign-in and sign-out, so a refresh that started before
  // can tell that its result belongs to a session that is gone.
  let generation = 0;

  function startNewGeneration() {
    generation += 1;
    inflight = null;
  }

  async function store(tokens: TokenPair) {
    accessToken = tokens.accessToken;
    await config.storage.write(tokens.refreshToken);
  }

  async function setTokens(tokens: TokenPair) {
    startNewGeneration();
    await store(tokens);
  }

  async function clear() {
    startNewGeneration();
    accessToken = null;
    await config.storage.clear();
  }

  async function refresh(): Promise<string | null> {
    const startedIn = generation;
    const refreshToken = await config.storage.read();
    if (!refreshToken) return null;
    try {
      const tokens = await config.exchange(refreshToken);
      if (generation !== startedIn) return null;
      await store(tokens);
      return tokens.accessToken;
    } catch (error) {
      // A late failure must not end the session that replaced this one.
      if (generation !== startedIn) return null;
      // Only a rejected token ends the session. Rate limits (429), server
      // errors and being offline must leave it in place for a later retry.
      if (error instanceof ApiError && error.status === 401) {
        await clear();
        config.onExpired();
        return null;
      }
      if (error instanceof ApiError && error.status === 429 && error.retryAfterMs) {
        rateLimit = { error, until: Date.now() + error.retryAfterMs };
      }
      throw error;
    }
  }

  return {
    getAccessToken: () => accessToken,
    setTokens,
    clear,
    hasStoredSession: async () => (await config.storage.read()) !== null,
    getRefreshToken: () => config.storage.read(),
    refreshAccessToken(): Promise<string | null> {
      // Asking again before the server's `Retry-After` has passed cannot work.
      if (rateLimit && Date.now() < rateLimit.until) {
        return Promise.reject(rateLimit.error);
      }
      if (inflight) return inflight;
      const request = refresh().finally(() => {
        // A newer session may have its own request in this slot by now.
        if (inflight === request) inflight = null;
      });
      inflight = request;
      return request;
    },
  };
}

export type Session = ReturnType<typeof createSession>;
