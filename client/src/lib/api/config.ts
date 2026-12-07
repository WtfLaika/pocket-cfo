import Constants from "expo-constants";
import { Platform } from "react-native";

const API_PORT = 4000;

/**
 * Release builds require an https `EXPO_PUBLIC_API_URL` and have no fallback.
 * In development the resolution order is:
 * 1. `EXPO_PUBLIC_API_URL`.
 * 2. The Metro host, so a physical device on the same network
 *    reaches the API running on the dev machine.
 * 3. The emulator loopback address.
 */
export function resolveApiUrl(
  configured = process.env.EXPO_PUBLIC_API_URL,
  hostUri = Constants.expoConfig?.hostUri,
  platform: string = Platform.OS,
  isDev: boolean = __DEV__,
) {
  const url = configured?.replace(/\/+$/, "");
  if (!isDev && !url?.startsWith("https://")) {
    // Failing at launch beats shipping an app that talks to nobody, or in clear text.
    throw new Error("Release builds need EXPO_PUBLIC_API_URL set to an https:// URL");
  }
  if (url) return url;
  const host = hostUri?.split(":")[0];
  if (host) return `http://${host}:${API_PORT}`;
  return platform === "android"
    ? `http://10.0.2.2:${API_PORT}`
    : `http://localhost:${API_PORT}`;
}

export const API_URL = resolveApiUrl();
