import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { LoadState } from "@/components/load-state";
import { edges } from "@/constants/theme";
import { formatRelativeTime } from "@/features/finance/format";
import { minutesSince } from "@/features/finance/mappers";
import { useSyncAll, useSyncStatus } from "@/features/finance/queries";
import type { SyncItem } from "@/features/finance/types";

export default function SyncScreen() {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const { data: status, isError, isPaused, refetch } = useSyncStatus();
  const syncAll = useSyncAll();
  const items = status?.items ?? [];
  const hasAccounts = items.length > 0;
  // The worker runs in the background; PENDING comes from the server, and the
  // socket / polling flips it back when each account finishes.
  const syncing = status?.overall === "PENDING" || syncAll.isPending;
  const handleBack = () => router.back();
  const handleForceSync = () => syncAll.mutate();
  const retry = () => void refetch();

  const lastSyncedAt = items
    .map((item) => item.lastSyncedAt)
    .filter((value): value is string => value !== null)
    .sort()
    .at(-1);
  const currentAsOf = lastSyncedAt
    ? t("sync.currentAsOf", {
        time: formatRelativeTime(minutesSince(lastSyncedAt) ?? 0, locale),
      })
    : t("sync.neverSynced");
  const syncStatusText = syncing ? t("sync.inProgress") : t("sync.monitored");
  const getEventDetail = (item: SyncItem) => {
    switch (item.detail) {
      case "newTransactions":
        return t("sync.details.newTransactions", { count: item.count });
      case "balanceUpdated":
        return t("sync.details.balanceUpdated");
      case "connectionError":
        return t("sync.details.connectionError");
      default:
        return t("sync.details.awaiting");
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
        {hasAccounts ? (
          <View className="rounded-2xl border border-accent-500/25 bg-accent-500/10 p-4">
            <Text className="font-mono text-[11px] font-bold uppercase tracking-[1.2px] text-accent-500">
              {syncStatusText}
            </Text>
            <Text className="mt-2 text-sm leading-5 text-dark-primary">
              {currentAsOf}
            </Text>
          </View>
        ) : null}
      </View>
      {status ? (
        <FlashList
          data={items}
          keyExtractor={(event) => event.accountId}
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
          ListEmptyComponent={
            <Text className="px-2 py-8 text-center text-sm text-dark-tertiary">
              {t("accounts.empty")}
            </Text>
          }
          ListFooterComponent={
            hasAccounts ? (
              <View>
              <Pressable
                accessibilityRole="button"
                disabled={syncing}
                onPress={handleForceSync}
                className={`mt-6 min-h-[52px] items-center justify-center rounded-2xl border border-dark-border bg-dark-surface pressed:bg-navy-800 ${syncing ? "opacity-50" : ""}`}>
                <Text className="font-mono text-xs font-bold text-dark-primary">
                  {syncAll.isPending ? t("sync.starting") : t("sync.force")}
                </Text>
              </Pressable>
              {syncAll.isError ? (
                <Text className="mt-3 text-center text-xs text-danger-500">
                  {t("sync.failed")}
                </Text>
              ) : null}
              </View>
            ) : null
          }
          className="flex-1"
          contentContainerClassName="px-5 pb-8"
        />
      ) : (
        <View className="px-5">
          <LoadState failed={isError || isPaused} onRetry={retry} />
        </View>
      )}
    </SafeAreaView>
  );
}
