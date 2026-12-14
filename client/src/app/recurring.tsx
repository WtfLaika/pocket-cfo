import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { LoadState } from "@/components/load-state";
import { edges } from "@/constants/theme";
import { formatShortDate } from "@/features/finance/format";
import { useRecurring, useRefresh } from "@/features/finance/queries";
import { useMoneyFormatter } from "@/features/finance/use-money-formatter";

export default function RecurringScreen() {
  const { t, i18n } = useTranslation();
  const { formatMoney } = useMoneyFormatter();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const { data, isError, isPaused, refetch } = useRecurring();
  const { refreshing, onRefresh } = useRefresh();
  const handleBack = () => router.back();
  const retry = () => void refetch();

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
            {t("recurring.title")}
          </Text>
        </View>
        <Text className="text-sm leading-5 text-dark-tertiary">
          {t("recurring.description")}
        </Text>
      </View>
      {data ? (
        <FlashList
          data={data}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <View className="rounded-2xl border border-dark-border bg-dark-surface p-4">
              <View className="flex-row items-center">
                <View className="flex-1">
                  <Text className="text-sm font-semibold text-dark-primary">
                    {item.merchant}
                  </Text>
                  <Text className="mt-1 text-xs text-dark-tertiary">
                    {t("recurring.monthly")} · {t("recurring.next", {
                      date: formatShortDate(item.nextDate, locale),
                    })}
                  </Text>
                </View>
                <Text
                  className={`font-mono text-sm font-bold ${item.direction === "inflow" ? "text-accent-500" : "text-dark-primary"}`}>
                  {formatMoney(item.amount)}
                </Text>
              </View>
              {item.priceChange ? (
                <View className="mt-4 rounded-xl bg-warning-500/10 px-3 py-2">
                  <Text className="font-mono text-[11px] font-bold text-warning-500">
                    {t("recurring.priceUp", {
                      amount: formatMoney(item.priceChange),
                    })}
                  </Text>
                </View>
              ) : null}
            </View>
          )}
          ItemSeparatorComponent={() => <View className="h-3" />}
          ListEmptyComponent={
            <Text className="px-2 py-8 text-center text-sm text-dark-tertiary">
              {t("recurring.empty")}
            </Text>
          }
          refreshing={refreshing}
          onRefresh={() => void onRefresh()}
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
