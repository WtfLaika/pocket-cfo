import type { ConfigContext, ExpoConfig } from "expo/config";

/**
 * The iOS Google client redirects to its reversed ID
 * (com.googleusercontent.apps.<id>), so the build has to register that scheme or
 * the callback never reaches the app. Mirrors `features/auth/google.tsx`.
 */
function googleSchemes(clientId: string | undefined): string[] {
  return clientId ? [clientId.split(".").reverse().join(".")] : [];
}

/** Adds to app.json. These are merged with its top-level `scheme`. */
export default function appConfig({ config }: ConfigContext): ExpoConfig {
  return {
    ...config,
    name: config.name ?? "Pocket CFO",
    slug: config.slug ?? "pocket-cfo",
    ios: {
      ...config.ios,
      scheme: googleSchemes(process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID),
    },
    // Android signs in with Google's native account picker, so it registers no
    // Google redirect scheme.
    android: config.android,
  };
}
