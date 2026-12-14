import { create } from "zustand";

import { useSecurityStore } from "@/features/security/security-store";
import { isTransientError, onSessionExpired, session } from "@/lib/api";
import type { ApiUser } from "@/lib/api/schemas";
import { readCachedProfile, writeCachedProfile } from "@/lib/profile-cache";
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
  signInWithGoogle: (idToken: string, createAccount?: boolean) => Promise<void>;
  /** Ends every session on the server, then clears this device. Throws if the server cannot be reached. */
  signOutEverywhere: () => Promise<void>;
  /** Deletes the account on the server, then wipes this device. Throws if the server refuses. */
  deleteAccount: (proof: authApi.DeleteAccountProof) => Promise<void>;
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
  const startSession = async (
    { user, tokens }: Awaited<ReturnType<typeof authApi.login>>,
    { deviceCheck = false } = {},
  ) => {
    await teardown;
    // A previous user's cache must never leak into the new session.
    await clearUserData();
    await session.setTokens(tokens);
    // Before the screens appear, so nothing shows unlocked, even for a frame.
    if (deviceCheck) useSecurityStore.getState().lock();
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
        if (!isTransientError(error)) {
          set({ status: "signedOut" });
          return;
        }
        // Offline, rate limited or a server error is not the same as being signed
        // out. With a saved profile, open on the cached data: the session cannot
        // be checked until the network is back, and then the first request
        // refreshes the token (or ends the session if the server rejects it).
        const profile = await readCachedProfile().catch(() => null);
        set(
          profile
            ? { status: "signedIn", user: profile }
            : { status: "unreachable" },
        );
      }
    },

    signIn: async (email, password) =>
      startSession(await authApi.login(email, password)),
    register: async (input) => startSession(await authApi.register(input)),
    // Google may sign in from the browser's existing session without a password,
    // so it must not unlock a locked device: the person still has to pass the check.
    signInWithGoogle: async (idToken, createAccount = false) =>
      startSession(await authApi.loginWithGoogle(idToken, createAccount), {
        deviceCheck: true,
      }),

    signOutEverywhere: async () => {
      // Only after the server confirms: signing out locally while the other
      // sessions stay alive would look like success and not be.
      await authApi.signOutEverywhere();
      await endSession();
    },

    deleteAccount: async (proof) => {
      await authApi.deleteAccount(proof);
      // The server already ended every session; this clears the device.
      await endSession();
    },

    setUser: (user) => set({ user }),

    signOut: async () => {
      // An unreadable token only means there is nothing to revoke.
      const refreshToken = await session.getRefreshToken().catch(() => null);
      // Clear local state before going to the network: the user can sign in
      // again while the request is pending, and that session must survive.
      await endSession();
      // Revoking server-side is best effort.
      if (refreshToken)
        await authApi.logout(refreshToken).catch(() => undefined);
    },
  };
});

// Keep the saved profile current, so the next offline launch opens with it.
useAuthStore.subscribe((state, previous) => {
  if (
    state.status !== "signedIn" ||
    !state.user ||
    state.user === previous.user
  )
    return;
  void writeCachedProfile(state.user).catch(() => undefined);
});

// The server ended the session (refresh rejected / reuse detected).
onSessionExpired(() => {
  if (useAuthStore.getState().status === "signedIn") void endSession();
});

export const selectCurrency = (state: AuthState) =>
  state.user?.currency ?? "USD";
