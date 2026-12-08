import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { AppState, BackHandler, Keyboard, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { LogoMark } from "@/components/logo-mark";
import { edges } from "@/constants/theme";
import { useAuthStore } from "@/features/auth/auth-store";

import { authenticate, type AuthOutcome } from "./authenticate";
import { useSecurityStore } from "./security-store";

const messageKeys = {
  failed: "lock.cancelled",
  unavailable: "lock.unavailable",
  success: "lock.useBiometrics",
} as const satisfies Record<AuthOutcome, string>;

function LockScreen() {
  const { t } = useTranslation();
  const unlock = useSecurityStore((state) => state.unlock);
  const setEnabled = useSecurityStore((state) => state.setEnabled);
  const signOut = useAuthStore((state) => state.signOut);
  const [unlocking, setUnlocking] = useState(false);
  const [outcome, setOutcome] = useState<AuthOutcome | null>(null);

  useEffect(() => {
    Keyboard.dismiss();
    // Android's back button must not navigate underneath the lock.
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => subscription.remove();
  }, []);

  const handleUnlock = async () => {
    setUnlocking(true);
    const result = await authenticate({
      promptMessage: t("lock.prompt"),
      fallbackLabel: t("lock.passcodeFallback"),
    });
    setUnlocking(false);
    setOutcome(result);
    if (result === "success") unlock();
  };

  // The only other way out: end the session, so a password is needed to return.
  const handleSignOut = () => {
    setEnabled(false);
    void signOut();
  };

  const message = unlocking
    ? t("lock.waiting")
    : t(outcome ? messageKeys[outcome] : "lock.useBiometrics");

  return (
    <View className="absolute inset-0" accessibilityViewIsModal>
      <SafeAreaView
        edges={edges}
        className="flex-1 items-center justify-between bg-bg px-7 py-12">
        <View className="items-center">
          <LogoMark compact />
          <Text className="mt-4 font-mono text-lg font-bold text-dark-primary">
            Pocket CFO
          </Text>
        </View>
        <View className="items-center">
          <View
            className={`h-24 w-24 items-center justify-center rounded-full border-2 ${unlocking ? "border-accent-500 bg-accent-500/15" : "border-dark-border bg-dark-surface"}`}>
            <Text className="text-4xl">{unlocking ? "🔓" : "🔐"}</Text>
          </View>
          <Text className="mt-7 text-center text-lg font-semibold text-dark-primary">
            {t("lock.title")}
          </Text>
          <Text className="mt-2 max-w-[260px] text-center text-sm leading-5 text-dark-tertiary">
            {message}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("lock.unlockAccessibility")}
            disabled={unlocking}
            onPress={() => void handleUnlock()}
            className="mt-8 min-h-[52px] items-center justify-center rounded-2xl bg-accent-500 px-7 pressed:opacity-70">
            <Text className="font-mono text-xs font-bold tracking-wide text-navy-950">
              {unlocking ? t("lock.authenticating") : t("lock.unlockButton")}
            </Text>
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={handleSignOut}
          className="min-h-[44px] justify-center rounded-xl px-4 pressed:bg-navy-800">
          <Text className="text-sm text-dark-tertiary">{t("settings.signOut")}</Text>
        </Pressable>
      </SafeAreaView>
    </View>
  );
}

/**
 * Covers the whole app while it is locked. An overlay rather than a route, so
 * there is nothing to swipe or navigate away from, and the screen underneath is
 * still there after unlocking.
 */
export function LockGate({ children }: { children: ReactNode }) {
  const status = useAuthStore((state) => state.status);
  const onboarded = useAuthStore((state) => state.user?.onboardingCompleted === true);
  const locked = useSecurityStore((state) => state.locked);
  const lock = useSecurityStore((state) => state.lock);
  const unlock = useSecurityStore((state) => state.unlock);
  const showLock = locked && status === "signedIn" && onboarded;

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (appState) => {
      // "background" only: the Face ID prompt itself makes the app "inactive".
      if (appState === "background" && useAuthStore.getState().status === "signedIn") {
        lock();
      }
    });
    return () => subscription.remove();
  }, [lock]);

  // Whoever signs in next proves who they are with their credentials.
  useEffect(() => {
    if (status === "signedOut") unlock();
  }, [status, unlock]);

  return (
    <View className="flex-1">
      <View
        className="flex-1"
        accessibilityElementsHidden={showLock}
        importantForAccessibility={showLock ? "no-hide-descendants" : "auto"}>
        {children}
      </View>
      {showLock ? <LockScreen /> : null}
    </View>
  );
}
