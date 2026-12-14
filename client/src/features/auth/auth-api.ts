import { http } from "@/lib/api";
import { authResultSchema, userSchema } from "@/lib/api/schemas";
import type { CurrencyCode } from "@/features/finance/types";

export function login(email: string, password: string) {
  return http.request("/v1/auth/login", {
    method: "POST",
    body: { email, password },
    auth: false,
    schema: authResultSchema,
  });
}

export function register(input: {
  email: string;
  password: string;
  displayName: string;
  locale: "en" | "es";
}) {
  return http.request("/v1/auth/register", {
    method: "POST",
    body: input,
    auth: false,
    schema: authResultSchema,
  });
}

/** Without `createAccount`, an unknown Google user is refused with a 404. */
export function loginWithGoogle(idToken: string, createAccount = false) {
  return http.request("/v1/auth/google", {
    method: "POST",
    body: { idToken, createAccount },
    auth: false,
    schema: authResultSchema,
  });
}

/** Proof that it is really the owner: their password, or a fresh Google ID token. */
export type DeleteAccountProof = { password: string } | { idToken: string };

export function deleteAccount(proof: DeleteAccountProof) {
  return http.request("/v1/me", { method: "DELETE", body: proof });
}

/** Ends every session of the user, on every device, this one included. */
export function signOutEverywhere() {
  return http.request("/v1/me/sessions", { method: "DELETE" });
}

export function logout(refreshToken: string) {
  return http.request("/v1/auth/logout", {
    method: "POST",
    body: { refreshToken },
    auth: false,
  });
}

export function fetchProfile() {
  return http.request("/v1/me", { schema: userSchema });
}

export function updateProfile(input: {
  currency?: CurrencyCode;
  locale?: "en" | "es";
  displayName?: string;
  onboardingCompleted?: boolean;
}) {
  return http.request("/v1/me", {
    method: "PATCH",
    body: input,
    schema: userSchema,
  });
}
