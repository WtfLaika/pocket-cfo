import * as SecureStore from "expo-secure-store";

import { userSchema, type ApiUser } from "@/lib/api/schemas";

const PROFILE_KEY = "pocket-cfo-profile";

/**
 * The signed-in user's profile, kept in the Keychain / Keystore beside the
 * refresh token. A cold start needs the network to confirm the session; this
 * is what lets the app open on its cached data when that is not possible.
 * Web has no stored session to restore, so it keeps nothing: see `.web.ts`.
 */
export async function readCachedProfile(): Promise<ApiUser | null> {
  const stored = await SecureStore.getItemAsync(PROFILE_KEY);
  if (!stored) return null;
  try {
    const parsed = userSchema.safeParse(JSON.parse(stored));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function writeCachedProfile(user: ApiUser): Promise<void> {
  await SecureStore.setItemAsync(PROFILE_KEY, JSON.stringify(user));
}

export async function clearCachedProfile(): Promise<void> {
  await SecureStore.deleteItemAsync(PROFILE_KEY);
}
