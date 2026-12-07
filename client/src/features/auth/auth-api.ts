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

export function loginWithGoogle(idToken: string) {
  return http.request("/v1/auth/google", {
    method: "POST",
    body: { idToken },
    auth: false,
    schema: authResultSchema,
  });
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
