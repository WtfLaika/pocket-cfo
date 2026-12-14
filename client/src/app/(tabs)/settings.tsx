import { FlashList } from "@shopify/flash-list";
import { Host, Picker } from "@expo/ui";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ScreenHeader } from "@/components/screen-header";
import { SectionHeader } from "@/components/section-header";
import { topEdges } from "@/constants/theme";
import { formatRelativeTime, getInitials } from "@/features/finance/format";
import { useAuthStore } from "@/features/auth/auth-store";
import { useAccounts, useRecurring, useSyncStatus } from "@/features/finance/queries";
import { minutesSince } from "@/features/finance/mappers";
import { setLockEnabled } from "@/features/security/authenticate";
import { useSecurityStore } from "@/features/security/security-store";
import { setAppLanguage, type AppLanguage } from "@/i18n";

export default function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const language: AppLanguage = locale === "es" ? "es" : "en";
  const securityEnabled = useSecurityStore((state) => state.enabled);
  const lock = useSecurityStore((state) => state.lock);
  const user = useAuthStore((state) => state.user);
  const signOut = useAuthStore((state) => state.signOut);
  const signOutEverywhere = useAuthStore((state) => state.signOutEverywhere);
  const accountCount = useAccounts().data?.length ?? 0;
  const recurringCount = useRecurring().data?.length ?? 0;
  const syncItems = useSyncStatus().data?.items;
  const lastSyncedAt = syncItems
    ?.map((item) => item.lastSyncedAt)
    .filter((value): value is string => value !== null)
    .sort()
    .at(-1);
  const handleAccountsPress = () => router.push("/accounts");
  const handleRecurringPress = () => router.push("/recurring");
  const handleExportPress = () => router.push("/export");
  const handleSyncPress = () => router.push("/sync");
  const handleSecurityToggle = async () => {
    const outcome = await setLockEnabled(!securityEnabled, {
      promptMessage: t("lock.prompt"),
      fallbackLabel: t("lock.passcodeFallback"),
    });
    if (outcome === "unavailable" && !securityEnabled) {
      Alert.alert(t("lock.setupRequired"));
    }
  };
  const handleLanguageChange = (value: string | number) => {
    if (value === "en" || value === "es") {
      void setAppLanguage(value);
    }
  };
  const handleSignOut = () => void signOut();
  const handleSignOutEverywhere = () =>
    Alert.alert(
      t("settings.signOutEverywhereTitle"),
      t("settings.signOutEverywhereBody"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("settings.signOutEverywhereConfirm"),
          style: "destructive",
          onPress: () =>
            void signOutEverywhere().catch(() =>
              Alert.alert(t("settings.signOutEverywhereFailed")),
            ),
        },
      ],
    );
  const handleDeleteAccountPress = () => router.push("/delete-account");
  const rows = [
    {
      id: "accounts",
      label: t("settings.accounts"),
      detail: t("settings.accountsConnected", { count: accountCount }),
      onPress: handleAccountsPress,
    },
    {
      id: "recurring",
      label: t("settings.recurringPayments"),
      detail: t("settings.scheduledPayments", { count: recurringCount }),
      onPress: handleRecurringPress,
    },
    {
      id: "export",
      label: t("settings.exportData"),
      detail: t("settings.exportDetail"),
      onPress: handleExportPress,
    },
    {
      id: "sync",
      label: t("settings.syncFeed"),
      detail: lastSyncedAt
        ? t("settings.lastSynced", {
            time: formatRelativeTime(minutesSince(lastSyncedAt) ?? 0, locale),
          })
        : t("settings.neverSynced"),
      onPress: handleSyncPress,
    },
  ];

  return (
    <SafeAreaView edges={topEdges} className="flex-1 bg-bg">
      <FlashList
        data={rows}
        keyExtractor={(row) => row.id}
        renderItem={({ item: row, index }) => (
          <Pressable
            onPress={row.onPress}
            className={`flex-row items-center border-x border-dark-border bg-dark-surface px-4 py-4 pressed:bg-navy-800 ${index === 0 ? "rounded-t-2xl border-t" : ""} ${index === rows.length - 1 ? "rounded-b-2xl border-b" : "border-b"}`}>
            <View className="flex-1">
              <Text className="text-sm font-semibold text-dark-primary">
                {row.label}
              </Text>
              <Text className="mt-1 text-xs text-dark-tertiary">
                {row.detail}
              </Text>
            </View>
            <Text className="text-xl text-dark-tertiary">›</Text>
          </Pressable>
        )}
        ListHeaderComponent={
          <View className="gap-7 pb-7">
            <View className="pt-3">
              <ScreenHeader
                eyebrow={t("settings.yourWorkspace")}
                title={t("navigation.settings")}
                action={
                  <View className="h-10 w-10 items-center justify-center rounded-xl border border-dark-border bg-dark-surface">
                    <Text className="font-mono text-xs font-bold text-accent-500">
                      {getInitials(user?.displayName ?? "")}
                    </Text>
                  </View>
                }
              />
            </View>
            <SectionHeader title={t("settings.workspace")} />
          </View>
        }
        ListFooterComponent={
          <View className="gap-7 pt-7">
            <View>
              <SectionHeader title={t("settings.preferences")} />
              <View className="flex-row items-center justify-between rounded-2xl border border-dark-border bg-dark-surface px-4 py-3">
                <Text className="flex-1 text-sm font-semibold text-dark-primary">
                  {t("settings.language")}
                </Text>
                <Host
                  matchContents={{ vertical: true }}
                  style={{ width: 160 }}>
                  <Picker
                    selectedValue={language}
                    onValueChange={handleLanguageChange}>
                    <Picker.Item label={t("languages.en")} value="en" />
                    <Picker.Item label={t("languages.es")} value="es" />
                  </Picker>
                </Host>
              </View>
            </View>
            <View>
              <SectionHeader title={t("settings.security")} />
              <View className="overflow-hidden rounded-2xl border border-dark-border bg-dark-surface">
                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: securityEnabled }}
                  onPress={() => void handleSecurityToggle()}
                  className="flex-row items-center px-4 py-4 pressed:bg-navy-800">
                  <View className="flex-1">
                    <Text className="text-sm font-semibold text-dark-primary">
                      {t("settings.biometricUnlock")}
                    </Text>
                    <Text className="mt-1 text-xs text-dark-tertiary">
                      {t("settings.protectDevice")}
                    </Text>
                  </View>
                  <View
                    className={`h-7 w-12 justify-center rounded-full px-1 ${securityEnabled ? "items-end bg-accent-500" : "items-start bg-navy-700"}`}>
                    <View className="h-5 w-5 rounded-full bg-theme-surface" />
                  </View>
                </Pressable>
              </View>
            </View>
            {securityEnabled ? (
              <Pressable
                accessibilityRole="button"
                onPress={lock}
                className="min-h-[48px] items-center justify-center rounded-2xl border border-dark-border bg-dark-surface pressed:bg-navy-800">
                <Text className="font-mono text-xs font-bold uppercase tracking-wide text-dark-primary">
                  {t("settings.lockPocketCfo")}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={handleSignOut}
              className="min-h-[48px] items-center justify-center rounded-2xl border border-danger-500/30 bg-danger-500/10 pressed:opacity-70">
              <Text className="font-mono text-xs font-bold uppercase tracking-wide text-danger-500">
                {t("settings.signOut")}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={handleSignOutEverywhere}
              className="min-h-[48px] items-center justify-center rounded-2xl border border-dark-border bg-dark-surface pressed:bg-navy-800">
              <Text className="font-mono text-xs font-bold uppercase tracking-wide text-dark-primary">
                {t("settings.signOutEverywhere")}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={handleDeleteAccountPress}
              className="min-h-[44px] items-center justify-center rounded-2xl pressed:opacity-70">
              <Text className="text-sm text-danger-500">
                {t("settings.deleteAccount")}
              </Text>
            </Pressable>
            <Text className="text-center text-xs text-dark-tertiary">
              {t("settings.signedInAs", { email: user?.email ?? "" })}
            </Text>
          </View>
        }
        className="flex-1"
        contentContainerClassName="px-5 pb-8"
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
}
