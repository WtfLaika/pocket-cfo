/**
 * Google's sign-in callback is a deep link that `expo-auth-session` consumes. The
 * router must not also treat it as a screen, or it shows "unmatched route".
 */
export function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}): string {
  if (!path.startsWith("com.googleusercontent.apps.")) return path;
  // An empty path means "stay put"; a cold start still needs somewhere to go.
  return initial ? "/" : "";
}
