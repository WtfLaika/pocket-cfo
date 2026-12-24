import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { LoadState } from "@/components/load-state";
import { PrimaryButton } from "@/components/primary-button";
import { RecurringRow } from "@/components/recurring-row";
import { edges } from "@/constants/theme";
import { monthlyEquivalent } from "@/features/finance/format";
import { useRecurring, useRefresh } from "@/features/finance/queries";
import type { RecurringPayment } from "@/features/finance/types";
import { useMoneyFormatter } from "@/features/finance/use-money-formatter";

type ListItem =
  | { type: "section"; key: string; title: string }
  | { type: "note"; key: string; text: string }
  | { type: "empty"; key: string }
  | { type: "payment"; key: string; payment: RecurringPayment };

export default function RecurringScreen() {
  const { t } = useTranslation();
  const { formatMoney } = useMoneyFormatter();
  const { data, isError, isPaused, refetch } = useRecurring();
  const { refreshing, onRefresh } = useRefresh();
  const handleBack = () => router.back();
  const handleAdd = () => router.push("/recurring/new");
  const retry = () => void refetch();
  const handleOpen = useCallback(
    (payment: RecurringPayment) =>
      router.push({ pathname: "/recurring/[id]", params: { id: payment.id } }),
    [],
  );

  const scheduled = data?.filter((item) => item.source === "scheduled") ?? [];
  const detected = data?.filter((item) => item.source === "detected") ?? [];
  const monthlyCost = scheduled
    .filter((item) => item.direction === "outflow")
    .reduce((sum, item) => sum + monthlyEquivalent(item.amount, item.cadence), 0);

  const items: ListItem[] = [
    { type: "section", key: "scheduled", title: t("recurring.scheduledSection") },
    ...(scheduled.length === 0
      ? [{ type: "empty", key: "empty" } as const]
      : scheduled.map((payment) => ({
          type: "payment" as const,
          key: payment.id,
          payment,
        }))),
    ...(detected.length === 0
      ? []
      : [
          {
            type: "section" as const,
            key: "detected",
            title: t("recurring.detectedSection"),
          },
          {
            type: "note" as const,
            key: "detected-note",
            text: t("recurring.detectedNote"),
          },
          ...detected.map((payment) => ({
            type: "payment" as const,
            key: payment.id,
            payment,
          })),
        ]),
  ];

  return (
    <SafeAreaView edges={edges} className="flex-1 bg-bg">
      <View className="gap-4 px-5 pb-4 pt-3">
        <View className="flex-row items-center gap-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("common.back")}
            onPress={handleBack}
            className="h-10 w-10 items-center justify-center rounded-xl border border-dark-border bg-dark-surface">
            <Text className="text-xl text-dark-primary">‹</Text>
          </Pressable>
          <Text className="flex-1 text-2xl font-semibold text-dark-primary">
            {t("recurring.title")}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("recurring.addAccessibility")}
            onPress={handleAdd}
            className="h-10 w-10 items-center justify-center rounded-xl bg-accent-500 pressed:opacity-80">
            <Text className="text-xl font-bold text-bg">+</Text>
          </Pressable>
        </View>
        <Text className="text-sm leading-5 text-dark-tertiary">
          {t("recurring.description")}
        </Text>
      </View>
      {data ? (
        <FlashList
          data={items}
          keyExtractor={(item) => item.key}
          getItemType={(item) => item.type}
          renderItem={({ item }) => {
            switch (item.type) {
              case "section":
                return (
                  <Text className="pb-3 pt-2 font-mono text-[11px] font-bold uppercase tracking-[1.2px] text-dark-tertiary">
                    {item.title}
                  </Text>
                );
              case "note":
                return (
                  <Text className="pb-3 text-xs leading-5 text-dark-tertiary">
                    {item.text}
                  </Text>
                );
              case "empty":
                return (
                  <View className="gap-4 pb-6">
                    <Text className="px-2 pt-2 text-center text-sm text-dark-tertiary">
                      {t("recurring.empty")}
                    </Text>
                    <PrimaryButton
                      title={t("recurring.addFirst")}
                      onPress={handleAdd}
                    />
                  </View>
                );
              case "payment":
                return (
                  <View className="pb-3">
                    <RecurringRow
                      payment={item.payment}
                      onPress={
                        item.payment.source === "scheduled" ? handleOpen : undefined
                      }
                    />
                  </View>
                );
            }
          }}
          ListHeaderComponent={
            scheduled.length > 0 ? (
              <View className="mb-4 rounded-3xl border border-dark-border bg-dark-surface p-5">
                <Text className="font-mono text-2xl font-bold text-dark-primary">
                  {t("recurring.perMonth", { amount: formatMoney(monthlyCost) })}
                </Text>
                <Text className="mt-1 text-sm text-dark-tertiary">
                  {t("recurring.scheduledCount", { count: scheduled.length })}
                </Text>
              </View>
            ) : null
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
