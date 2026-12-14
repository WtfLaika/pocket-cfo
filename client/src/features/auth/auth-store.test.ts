import { ApiError, NetworkError, onSessionExpired, session } from "@/lib/api";
import { readCachedProfile, writeCachedProfile } from "@/lib/profile-cache";
import { useSecurityStore } from "@/features/security/security-store";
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
jest.mock("@/lib/profile-cache", () => ({
  readCachedProfile: jest.fn(async () => null),
  writeCachedProfile: jest.fn(async () => undefined),
}));
jest.mock("expo-secure-store", () => ({ getItem: jest.fn(() => null), setItem: jest.fn() }));
jest.mock("./auth-api", () => ({
  login: jest.fn(),
  fetchProfile: jest.fn(),
  deleteAccount: jest.fn(),
  signOutEverywhere: jest.fn(),
  loginWithGoogle: jest.fn(),
  logout: jest.fn(),
}));

const cachedUser = {
  id: "u1",
  email: "a@example.com",
  displayName: "Ada",
  currency: "USD" as const,
  locale: "en" as const,
  onboardingCompleted: true,
};

describe("auth bootstrap", () => {
  beforeEach(() => {
    // Not clearAllMocks: it would forget the `onSessionExpired` listener that
    // the store registered when it loaded, which a later test needs.
    for (const mock of [session.clear, session.refreshAccessToken, writeCachedProfile]) {
      jest.mocked(mock).mockClear();
    }
    jest.mocked(session.hasStoredSession).mockResolvedValue(true);
    jest.mocked(readCachedProfile).mockResolvedValue(null);
    useAuthStore.setState({ status: "booting", user: null });
  });

  it("offers a retry instead of signing out when the refresh is rate limited", async () => {
    jest
      .mocked(session.refreshAccessToken)
      .mockRejectedValueOnce(new ApiError(429, "Too many requests"));
    await useAuthStore.getState().bootstrap();
    expect(useAuthStore.getState().status).toBe("unreachable");
  });

  it("offers a retry when offline and nothing was saved to open with", async () => {
    jest.mocked(session.refreshAccessToken).mockRejectedValueOnce(new NetworkError());

    await useAuthStore.getState().bootstrap();

    expect(useAuthStore.getState().status).toBe("unreachable");
  });

  it("opens on the cached data when offline and a profile was saved", async () => {
    jest.mocked(session.refreshAccessToken).mockRejectedValueOnce(new NetworkError());
    jest.mocked(readCachedProfile).mockResolvedValueOnce(cachedUser);

    await useAuthStore.getState().bootstrap();

    expect(useAuthStore.getState().status).toBe("signedIn");
    expect(useAuthStore.getState().user).toEqual(cachedUser);
    // Offline is not a reason to forget the session.
    expect(session.clear).not.toHaveBeenCalled();
  });

  it("opens on the cached data when the profile request fails after a refresh", async () => {
    jest.mocked(session.refreshAccessToken).mockResolvedValueOnce("access");
    jest.mocked(authApi.fetchProfile).mockRejectedValueOnce(new NetworkError());
    jest.mocked(readCachedProfile).mockResolvedValueOnce(cachedUser);

    await useAuthStore.getState().bootstrap();

    expect(useAuthStore.getState().status).toBe("signedIn");
  });

  it("signs out when the server rejects the session, even with a saved profile", async () => {
    jest
      .mocked(session.refreshAccessToken)
      .mockRejectedValueOnce(new ApiError(403, "Forbidden"));
    jest.mocked(readCachedProfile).mockResolvedValue(cachedUser);

    await useAuthStore.getState().bootstrap();

    expect(useAuthStore.getState().status).toBe("signedOut");
  });

  it("saves the profile after a successful start so the next launch can open offline", async () => {
    jest.mocked(session.refreshAccessToken).mockResolvedValueOnce("access");
    jest.mocked(authApi.fetchProfile).mockResolvedValueOnce(cachedUser);

    await useAuthStore.getState().bootstrap();

    expect(writeCachedProfile).toHaveBeenCalledWith(cachedUser);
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

describe("app lock after signing in", () => {
  /** Whether the lock was already on at the moment the app became signed in. */
  function lockedWhenSignedIn() {
    const seen: boolean[] = [];
    const unsubscribe = useAuthStore.subscribe((state) => {
      if (state.status === "signedIn") seen.push(useSecurityStore.getState().locked);
    });
    return { seen, stop: unsubscribe };
  }

  beforeEach(() => {
    useAuthStore.setState({ status: "signedOut", user: null });
    useSecurityStore.setState({ enabled: true, locked: false });
  });

  it("asks for the device check after Google, which may reuse the browser's session", async () => {
    jest.mocked(authApi.loginWithGoogle).mockResolvedValueOnce(loginResult);
    const { seen, stop } = lockedWhenSignedIn();

    await useAuthStore.getState().signInWithGoogle("id-token");
    stop();

    // Plain sign-in must not ask the API to create an account.
    expect(authApi.loginWithGoogle).toHaveBeenCalledWith("id-token", false);

    expect(useAuthStore.getState().status).toBe("signedIn");
    // Locked before the screens appear, so nothing shows unlocked even for a frame.
    expect(seen).toEqual([true]);
  });

  it("asks the API to create the account only when told to", async () => {
    jest.mocked(authApi.loginWithGoogle).mockResolvedValueOnce(loginResult);

    await useAuthStore.getState().signInWithGoogle("id-token", true);

    expect(authApi.loginWithGoogle).toHaveBeenLastCalledWith("id-token", true);
  });

  it("does not ask after a password, which the person just typed", async () => {
    jest.mocked(authApi.login).mockResolvedValueOnce(loginResult);

    await useAuthStore.getState().signIn("a@example.com", "password");

    expect(useAuthStore.getState().status).toBe("signedIn");
    expect(useSecurityStore.getState().locked).toBe(false);
  });

  it("stays unlocked after Google when the lock is turned off", async () => {
    useSecurityStore.setState({ enabled: false, locked: false });
    jest.mocked(authApi.loginWithGoogle).mockResolvedValueOnce(loginResult);

    await useAuthStore.getState().signInWithGoogle("id-token");

    expect(useSecurityStore.getState().locked).toBe(false);
  });
});

describe("delete account", () => {
  beforeEach(() => {
    jest.mocked(authApi.deleteAccount).mockReset();
    jest.mocked(authApi.logout).mockClear();
    jest.mocked(session.clear).mockClear();
    jest.mocked(clearUserData).mockClear();
    useAuthStore.setState({ status: "signedIn", user: cachedUser });
  });

  it("wipes this device once the server has deleted the account", async () => {
    jest.mocked(authApi.deleteAccount).mockResolvedValueOnce(undefined);

    await useAuthStore.getState().deleteAccount({ password: "correct-horse" });

    expect(authApi.deleteAccount).toHaveBeenCalledWith({ password: "correct-horse" });
    expect(useAuthStore.getState().status).toBe("signedOut");
    expect(useAuthStore.getState().user).toBeNull();
    expect(session.clear).toHaveBeenCalled();
    // Cached data, the saved profile and exported files all go with the account.
    expect(clearUserData).toHaveBeenCalled();
    // There is no session left on the server to revoke.
    expect(authApi.logout).not.toHaveBeenCalled();
  });

  it("keeps the session and the data when the server refuses", async () => {
    jest.mocked(authApi.deleteAccount).mockRejectedValueOnce(new ApiError(403, "No"));

    await expect(
      useAuthStore.getState().deleteAccount({ password: "wrong" }),
    ).rejects.toBeInstanceOf(ApiError);

    expect(useAuthStore.getState().status).toBe("signedIn");
    expect(session.clear).not.toHaveBeenCalled();
    expect(clearUserData).not.toHaveBeenCalled();
  });
});

describe("sign out everywhere", () => {
  beforeEach(() => {
    jest.mocked(authApi.signOutEverywhere).mockReset();
    jest.mocked(authApi.logout).mockClear();
    jest.mocked(session.clear).mockClear();
    jest.mocked(clearUserData).mockClear();
    useAuthStore.setState({ status: "signedIn", user: cachedUser });
  });

  it("clears this device once the server has ended every session", async () => {
    jest.mocked(authApi.signOutEverywhere).mockResolvedValueOnce(undefined);

    await useAuthStore.getState().signOutEverywhere();

    expect(authApi.signOutEverywhere).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().status).toBe("signedOut");
    expect(useAuthStore.getState().user).toBeNull();
    expect(session.clear).toHaveBeenCalled();
    expect(clearUserData).toHaveBeenCalled();
    // The server already revoked this device's token with the rest.
    expect(authApi.logout).not.toHaveBeenCalled();
  });

  it("stays signed in when the server cannot be reached, so it never looks done when it is not", async () => {
    jest.mocked(authApi.signOutEverywhere).mockRejectedValueOnce(new NetworkError());

    await expect(useAuthStore.getState().signOutEverywhere()).rejects.toBeInstanceOf(
      NetworkError,
    );

    expect(useAuthStore.getState().status).toBe("signedIn");
    expect(session.clear).not.toHaveBeenCalled();
  });
});
