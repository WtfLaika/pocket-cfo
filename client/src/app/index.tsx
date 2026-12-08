import { router } from "expo-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { PrimaryButton } from "@/components/primary-button";
import { edges } from "@/constants/theme";
import { useAuthStore } from "@/features/auth/auth-store";
import { useAppColors } from "@/hooks/use-app-colors";
import "../../global.css";

/** Boot screen: restores the session, then sends the user to the right place. */
export default function HomeScreen() {
  const { t } = useTranslation();
  const colors = useAppColors();
  const status = useAuthStore((state) => state.status);
  const onboarded = useAuthStore(
    (state) => state.user?.onboardingCompleted === true,
  );
  const bootstrap = useAuthStore((state) => state.bootstrap);

  useEffect(() => {
    // Only the cold start restores a session; later visits just route.
    if (useAuthStore.getState().status === "booting") void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (status === "signedOut") router.replace("/sign-in");
    if (status === "signedIn") router.replace(onboarded ? "/(tabs)" : "/onboarding");
  }, [status, onboarded]);

  if (status === "unreachable") {
    return (
      <SafeAreaView
        edges={edges}
        className="flex-1 items-center justify-center gap-4 bg-bg px-8">
        <Text className="text-center text-xl font-semibold text-dark-primary">
          {t("auth.unreachableTitle")}
        </Text>
        <Text className="text-center text-sm leading-5 text-dark-tertiary">
          {t("auth.unreachableBody")}
        </Text>
        <View className="w-full pt-2">
          <PrimaryButton title={t("common.retry")} onPress={() => void bootstrap()} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      edges={edges}
      className="flex-1 items-center justify-center bg-bg">
      <View className="h-10 w-10 items-center justify-center rounded-full bg-accent-500/15">
        <ActivityIndicator color={colors.accent} />
      </View>
    </SafeAreaView>
  );
}
