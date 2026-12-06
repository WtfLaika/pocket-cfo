import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { syncEvents } from "@/constants/screens";
import { edges } from "@/constants/theme";
import { formatRelativeTime } from "@/features/finance/format";

export default function SyncScreen() {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const [syncing, setSyncing] = useState(false);
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleBack = () => router.back();
  const handleForceSync = () => {
    if (syncTimer.current) {
      clearTimeout(syncTimer.current);
    }
    setSyncing(true);
    syncTimer.current = setTimeout(() => {
      setSyncing(false);
      syncTimer.current = null;
    }, 900);
  };

  useEffect(() => {
    return () => {
      if (syncTimer.current) {
        clearTimeout(syncTimer.current);
      }
    };
  }, []);
  const syncStatusText = syncing
    ? t("sync.inProgress")
    : t("sync.monitored");
  const getEventDetail = (event: (typeof syncEvents)[number]) => {
    switch (event.detail) {
      case "newTransactions":
        return t("sync.details.newTransactions", { count: event.count });
      case "balanceUpdated":
        return t("sync.details.balanceUpdated");
      case "awaiting":
        return t("sync.details.awaiting");
      case "connectionError":
        return t("sync.details.connectionError");
    }
  };

  return (
    <SafeAreaView edges={edges} className="flex-1 bg-bg">
      <View className="gap-6 px-5 pb-5 pt-3">
        <View className="flex-row items-center gap-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("common.back")}
            onPress={handleBack}
            className="h-10 w-10 items-center justify-center rounded-xl border border-dark-border bg-dark-surface">
            <Text className="text-xl text-dark-primary">‹</Text>
          </Pressable>
          <Text className="text-2xl font-semibold text-dark-primary">
            {t("sync.title")}
          </Text>
        </View>
        <View className="rounded-2xl border border-accent-500/25 bg-accent-500/10 p-4">
          <Text className="font-mono text-[11px] font-bold uppercase tracking-[1.2px] text-accent-500">
            {syncStatusText}
          </Text>
          <Text className="mt-2 text-sm leading-5 text-dark-primary">
            {t("sync.currentAsOf", {
              time: formatRelativeTime(2, locale),
            })}
          </Text>
        </View>
      </View>
      <FlashList
        data={syncEvents}
        keyExtractor={(event) => event.label}
        renderItem={({ item: event }) => (
          <View className="flex-row items-center rounded-2xl border border-dark-border bg-dark-surface p-4">
            <View className="flex-1">
              <Text className="text-sm font-semibold text-dark-primary">
                {event.label}
              </Text>
              <Text className="mt-1 text-xs text-dark-tertiary">
                {getEventDetail(event)}
              </Text>
            </View>
            <Text
              className={`font-mono text-[10px] font-bold ${event.state === "FAILED" ? "text-danger-500" : event.state === "PENDING" ? "text-warning-500" : "text-accent-500"}`}>
              {t(`sync.states.${event.state}`)}
            </Text>
          </View>
        )}
        ItemSeparatorComponent={() => <View className="h-3" />}
        ListFooterComponent={
          <Pressable
            onPress={handleForceSync}
            className="mt-6 min-h-[52px] items-center justify-center rounded-2xl border border-dark-border bg-dark-surface pressed:bg-navy-800">
            <Text className="font-mono text-xs font-bold text-dark-primary">
              {t("sync.force")}
            </Text>
          </Pressable>
        }
        className="flex-1"
        contentContainerClassName="px-5 pb-8"
      />
    </SafeAreaView>
  );
}
