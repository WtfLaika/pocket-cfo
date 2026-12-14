import type { ApiUser } from "@/lib/api/schemas";

/** The browser keeps no session across reloads, so there is nothing to restore. */
export async function readCachedProfile(): Promise<ApiUser | null> {
  return null;
}

export async function writeCachedProfile(user: ApiUser): Promise<void> {
  void user;
}

export async function clearCachedProfile(): Promise<void> {}
