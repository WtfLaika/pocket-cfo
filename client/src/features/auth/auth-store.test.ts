import { ApiError, onSessionExpired, session } from "@/lib/api";
import { clearUserData } from "@/lib/query-client";

import * as authApi from "./auth-api";
import { useAuthStore } from "./auth-store";

jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api/http"),
  onSessionExpired: jest.fn(),
  session: {
    hasStoredSession: jest.fn(async () => true),
    refreshAccessToken: jest.fn(),
    getRefreshToken: jest.fn(async () => "refresh-old"),
    setTokens: jest.fn(),
    clear: jest.fn(),
  },
}));
jest.mock("@/lib/query-client", () => ({ clearUserData: jest.fn() }));
jest.mock("./auth-api", () => ({ login: jest.fn(), logout: jest.fn() }));

describe("auth bootstrap", () => {
  it("offers a retry instead of signing out when the refresh is rate limited", async () => {
    jest
      .mocked(session.refreshAccessToken)
      .mockRejectedValueOnce(new ApiError(429, "Too many requests"));
    await useAuthStore.getState().bootstrap();
    expect(useAuthStore.getState().status).toBe("unreachable");
  });
});

/** Holds the next cache wipe open until the test releases it. */
function delayCleanup() {
  let finish = () => {};
  jest.mocked(clearUserData).mockReturnValueOnce(
    new Promise((resolve) => {
      finish = () => resolve(undefined);
    }),
  );
  return () => finish();
}

const flush = () => new Promise<void>((resolve) => setImmediate(() => resolve()));

const loginResult = {
  user: { id: "user-2" },
  tokens: { accessToken: "access-new", refreshToken: "refresh-new" },
} as Awaited<ReturnType<typeof authApi.login>>;

describe("sign out", () => {
  beforeEach(() => {
    useAuthStore.setState({ status: "signedIn" });
    jest.mocked(authApi.logout).mockResolvedValue(undefined);
    jest.mocked(session.setTokens).mockClear();
  });

  it("offers sign-in only after local cleanup, and holds back a new session", async () => {
    const finishCleanup = delayCleanup();
    jest.mocked(authApi.login).mockResolvedValueOnce(loginResult);

    const signingOut = useAuthStore.getState().signOut();
    await flush();
    expect(useAuthStore.getState().status).toBe("signingOut");

    const signingIn = useAuthStore.getState().signIn("a@example.com", "password");
    await flush();
    expect(session.setTokens).not.toHaveBeenCalled();

    finishCleanup();
    await Promise.all([signingOut, signingIn]);
    expect(session.setTokens).toHaveBeenCalledWith(loginResult.tokens);
    expect(useAuthStore.getState().status).toBe("signedIn");
  });

  it("does the same when the server ends the session", async () => {
    const expire = jest.mocked(onSessionExpired).mock.calls[0][0];
    const finishCleanup = delayCleanup();

    expire();
    await flush();
    expect(useAuthStore.getState().status).toBe("signingOut");

    finishCleanup();
    await flush();
    expect(useAuthStore.getState().status).toBe("signedOut");
  });

  it("still reaches sign-in, and revokes the token, when deleting it fails", async () => {
    jest.mocked(session.clear).mockRejectedValueOnce(new Error("keychain unavailable"));

    await useAuthStore.getState().signOut();

    expect(useAuthStore.getState().status).toBe("signedOut");
    expect(authApi.logout).toHaveBeenCalledWith("refresh-old");
  });

  it("does not wipe a session started while the logout request is pending", async () => {
    let finishLogout = () => {};
    jest.mocked(authApi.logout).mockReturnValueOnce(
      new Promise((resolve) => {
        finishLogout = () => resolve(undefined);
      }),
    );
    jest.mocked(authApi.login).mockResolvedValueOnce(loginResult);

    const signingOut = useAuthStore.getState().signOut();
    await useAuthStore.getState().signIn("a@example.com", "password");
    jest.mocked(session.clear).mockClear();
    jest.mocked(clearUserData).mockClear();
    finishLogout();
    await signingOut;

    expect(authApi.logout).toHaveBeenCalledWith("refresh-old");
    expect(session.clear).not.toHaveBeenCalled();
    expect(clearUserData).not.toHaveBeenCalled();
    expect(useAuthStore.getState().status).toBe("signedIn");
  });
});
