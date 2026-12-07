import { ApiError, session } from "@/lib/api";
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

describe("sign out", () => {
  it("does not wipe a session started while the logout request is pending", async () => {
    let finishLogout = () => {};
    jest.mocked(authApi.logout).mockReturnValueOnce(
      new Promise((resolve) => {
        finishLogout = () => resolve(undefined);
      }),
    );
    jest.mocked(authApi.login).mockResolvedValueOnce({
      user: { id: "user-2" },
      tokens: { accessToken: "access-new", refreshToken: "refresh-new" },
    } as Awaited<ReturnType<typeof authApi.login>>);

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
