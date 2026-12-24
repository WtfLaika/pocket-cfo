import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { DefaultTheme, DarkTheme, Stack, ThemeProvider } from "expo-router";
import { Suspense } from "react";
import { View, useColorScheme } from "react-native";
import "@/global.css";
import "@/i18n";

import { useAuthStore } from "@/features/auth/auth-store";
import { useRealtime } from "@/features/realtime/use-realtime";
import { LockGate } from "@/features/security/lock-gate";
import { useAppColors } from "@/hooks/use-app-colors";
import { CACHE_MAX_AGE_MS, queryClient } from "@/lib/query-client";
import { queryPersister } from "@/lib/query-persister";
import "../../global.css";

const persistOptions = {
  persister: queryPersister,
  maxAge: CACHE_MAX_AGE_MS,
};

/** Mounted only while signed in, so the socket lives exactly as long as the session. */
function RealtimeBridge() {
  useRealtime();
  return null;
}

export default function RootLayout() {
  const scheme = useColorScheme();
  const colors = useAppColors();
  const signedIn = useAuthStore((state) => state.status === "signedIn");
  const signedOut = useAuthStore((state) => state.status === "signedOut");
  const onboarded = useAuthStore(
    (state) => state.user?.onboardingCompleted === true,
  );
  const navigationTheme = scheme === "dark" ? DarkTheme : DefaultTheme;
  const theme = {
    ...navigationTheme,
    colors: {
      ...navigationTheme.colors,
      primary: colors.accent,
      background: colors.background,
      card: colors.surface,
      text: colors.primary,
      border: colors.border,
      notification: colors.danger,
    },
  };

  return (
    <Suspense fallback={<View className="flex-1 bg-bg" />}>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={persistOptions}>
        <ThemeProvider value={theme}>
          {signedIn && onboarded ? <RealtimeBridge /> : null}
          <LockGate>
            <Stack
              screenOptions={{
                contentStyle: { backgroundColor: colors.background },
                headerShown: false,
              }}>
              {/* `index` boots the session and routes; guards below redirect to it. */}
              <Stack.Screen name="index" />
              <Stack.Protected guard={signedOut}>
                <Stack.Screen name="sign-in" />
              </Stack.Protected>
              <Stack.Protected guard={signedIn && !onboarded}>
                <Stack.Screen name="onboarding" />
              </Stack.Protected>
              <Stack.Protected guard={signedIn && onboarded}>
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="accounts" />
                <Stack.Screen name="budget/[id]" />
                <Stack.Screen name="budget/new" />
                <Stack.Screen name="delete-account" />
                <Stack.Screen name="export" />
                <Stack.Screen name="language" />
                <Stack.Screen name="recurring" />
                <Stack.Screen name="recurring/new" />
                <Stack.Screen name="recurring/edit" />
                <Stack.Screen name="recurring/[id]" />
                <Stack.Screen name="sync" />
                <Stack.Screen name="transaction/[id]" />
                <Stack.Screen name="transaction/edit" />
                <Stack.Screen name="transaction/new" />
              </Stack.Protected>
            </Stack>
          </LockGate>
        </ThemeProvider>
      </PersistQueryClientProvider>
    </Suspense>
  );
}
