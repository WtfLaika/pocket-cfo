import { create } from "zustand";

import { isTransientError, onSessionExpired, session } from "@/lib/api";
import type { ApiUser } from "@/lib/api/schemas";
import { clearUserData } from "@/lib/query-client";

import * as authApi from "./auth-api";

type AuthStatus =
  | "booting"
  | "signedOut"
  | "signedIn"
  | "signingOut"
  | "unreachable";

type AuthState = {
  status: AuthStatus;
  user: ApiUser | null;
  bootstrap: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  register: (input: {
    email: string;
    password: string;
    displayName: string;
    locale: "en" | "es";
  }) => Promise<void>;
  signInWithGoogle: (idToken: string) => Promise<void>;
  setUser: (user: ApiUser) => void;
  signOut: () => Promise<void>;
};

let teardown: Promise<void> | null = null;

/**
 * Wipes the local session. Sign-in is offered only once this is done, so the
 * old session's cleanup can never delete a new one.
 */
function endSession(): Promise<void> {
  teardown ??= (async () => {
    // Closes the signed-in screens, but does not show sign-in yet.
    useAuthStore.setState({ status: "signingOut", user: null });
    // A failed deletion must not leave the user stuck here.
    await Promise.allSettled([session.clear(), clearUserData()]);
    useAuthStore.setState({ status: "signedOut" });
  })().finally(() => {
    teardown = null;
  });
  return teardown;
}

export const useAuthStore = create<AuthState>((set) => {
  const startSession = async ({
    user,
    tokens,
  }: Awaited<ReturnType<typeof authApi.login>>) => {
    await teardown;
    // A previous user's cache must never leak into the new session.
    await clearUserData();
    await session.setTokens(tokens);
    set({ status: "signedIn", user });
  };

  return {
    status: "booting",
    user: null,

    bootstrap: async () => {
      set({ status: "booting" });
      try {
        if (!(await session.hasStoredSession())) {
          await clearUserData();
          set({ status: "signedOut", user: null });
          return;
        }
        // Refreshing first both validates the session and yields an access token.
        const token = await session.refreshAccessToken();
        if (!token) {
          set({ status: "signedOut", user: null });
          return;
        }
        set({ status: "signedIn", user: await authApi.fetchProfile() });
      } catch (error) {
        // Offline or rate limited at launch must not look like being signed out.
        set({ status: isTransientError(error) ? "unreachable" : "signedOut" });
      }
    },

    signIn: async (email, password) => startSession(await authApi.login(email, password)),
    register: async (input) => startSession(await authApi.register(input)),
    signInWithGoogle: async (idToken) =>
      startSession(await authApi.loginWithGoogle(idToken)),

    setUser: (user) => set({ user }),

    signOut: async () => {
      // An unreadable token only means there is nothing to revoke.
      const refreshToken = await session.getRefreshToken().catch(() => null);
      // Clear local state before going to the network: the user can sign in
      // again while the request is pending, and that session must survive.
      await endSession();
      // Revoking server-side is best effort.
      if (refreshToken) await authApi.logout(refreshToken).catch(() => undefined);
    },
  };
});

// The server ended the session (refresh rejected / reuse detected).
onSessionExpired(() => {
  if (useAuthStore.getState().status === "signedIn") void endSession();
});

export const selectCurrency = (state: AuthState) => state.user?.currency ?? "USD";
