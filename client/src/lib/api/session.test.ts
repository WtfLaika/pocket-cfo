import { ApiError } from "./http";
import { createSession, type TokenPair } from "./session";

/** A session whose refresh request stays pending until the test settles it. */
function setup() {
  let stored: string | null = "refresh-old";
  const expired = jest.fn();
  let resolve: (tokens: TokenPair) => void = () => {};
  let reject: (error: Error) => void = () => {};
  const exchange = jest.fn(
    () =>
      new Promise<TokenPair>((onResolve, onReject) => {
        resolve = onResolve;
        reject = onReject;
      }),
  );
  const session = createSession({
    storage: {
      read: async () => stored,
      write: async (token) => {
        stored = token;
      },
      clear: async () => {
        stored = null;
      },
    },
    exchange,
    onExpired: expired,
  });
  return {
    session,
    expired,
    exchange,
    getStored: () => stored,
    succeed: () => resolve({ accessToken: "access-late", refreshToken: "refresh-late" }),
    fail: () => reject(new ApiError(401, "Invalid refresh token")),
  };
}

const flush = () => new Promise<void>((resolve) => setImmediate(() => resolve()));
const newTokens = { accessToken: "access-new", refreshToken: "refresh-new" };

describe("a refresh still pending when the session changes", () => {
  it("does not restore a session that was signed out", async () => {
    const { session, succeed, getStored } = setup();
    const refreshing = session.refreshAccessToken();
    await flush();
    await session.clear();
    succeed();

    await expect(refreshing).resolves.toBeNull();
    expect(getStored()).toBeNull();
    expect(session.getAccessToken()).toBeNull();
  });

  it.each(["succeed", "fail"] as const)(
    "leaves a newer session alone when it later does %s",
    async (outcome) => {
      const context = setup();
      const refreshing = context.session.refreshAccessToken();
      await flush();
      await context.session.setTokens(newTokens);
      context[outcome]();

      await expect(refreshing).resolves.toBeNull();
      expect(context.getStored()).toBe("refresh-new");
      expect(context.session.getAccessToken()).toBe("access-new");
      expect(context.expired).not.toHaveBeenCalled();
    },
  );

  it("is not shared with the newer session", async () => {
    const { session, exchange } = setup();
    void session.refreshAccessToken();
    await flush();
    await session.setTokens(newTokens);
    void session.refreshAccessToken();
    await flush();

    expect(exchange).toHaveBeenLastCalledWith("refresh-new");
  });
});
