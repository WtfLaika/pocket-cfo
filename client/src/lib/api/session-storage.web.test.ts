import { queryPersister } from "../query-persister.web";
import { createSession } from "./session";
import { refreshStorage } from "./session-storage.web";

// What the browser does: every SecureStore call fails.
jest.mock("expo-secure-store", () => {
  const unavailable = () => {
    throw new Error("SecureStore is not available on web");
  };
  return {
    getItemAsync: unavailable,
    setItemAsync: unavailable,
    deleteItemAsync: unavailable,
  };
});

describe("web session storage", () => {
  it("accepts, refreshes and clears a session without SecureStore", async () => {
    const session = createSession({
      storage: refreshStorage,
      exchange: async () => ({ accessToken: "access-2", refreshToken: "refresh-2" }),
      onExpired: jest.fn(),
    });
    expect(await session.hasStoredSession()).toBe(false);

    await session.setTokens({ accessToken: "access-1", refreshToken: "refresh-1" });
    await expect(session.refreshAccessToken()).resolves.toBe("access-2");
    expect(await session.getRefreshToken()).toBe("refresh-2");

    await session.clear();
    expect(await session.hasStoredSession()).toBe(false);
  });

  it("clears and restores the query cache without SecureStore", async () => {
    await expect(queryPersister.removeClient()).resolves.toBeUndefined();
    await expect(queryPersister.restoreClient()).resolves.toBeUndefined();
  });
});
