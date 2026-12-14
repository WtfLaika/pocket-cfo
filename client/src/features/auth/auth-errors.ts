import type { TFunction } from "i18next";

import { ApiError, NetworkError } from "@/lib/api";

/** Same, for deleting the account: a 403 means the confirmation did not match. */
export function deleteAccountErrorMessage(t: TFunction<"translation">, error: unknown) {
  if (error instanceof NetworkError) return t("auth.networkError");
  if (error instanceof ApiError) {
    if (error.status === 403) return t("deleteAccount.wrongConfirmation");
    if (error.status === 429) return t("auth.tooManyAttempts");
  }
  return t("deleteAccount.failed");
}

/** Maps API / transport failures to localised, user-safe copy. */
export function authErrorMessage(t: TFunction<"translation">, error: unknown) {
  if (error instanceof NetworkError) return t("auth.networkError");
  if (error instanceof ApiError) {
    if (error.status === 401) return t("auth.invalidCredentials");
    // Only Google sign-in answers 404: no account exists for that Google user.
    if (error.status === 404) return t("auth.googleNotRegistered");
    if (error.status === 409) return t("auth.emailTaken");
    if (error.status === 429) return t("auth.tooManyAttempts");
  }
  return t("auth.genericError");
}
