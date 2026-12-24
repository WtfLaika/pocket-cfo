import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { BudgetRow } from "@/components/budget-row";
import { LoadState } from "@/components/load-state";
import { MetricCard } from "@/components/metric-card";
import { ScreenHeader } from "@/components/screen-header";
import { SectionHeader } from "@/components/section-header";
import { topEdges } from "@/constants/theme";
import { formatMonthYear, formatNumber } from "@/features/finance/format";
import { currentMonthUtc, shiftMonth } from "@/features/finance/month";
import { useBudgets, useRefresh } from "@/features/finance/queries";
import { useMoneyFormatter } from "@/features/finance/use-money-formatter";

import type { Budget } from "@/features/finance/types";

const EMPTY: Budget[] = [];

export default function BudgetsScreen() {
  const { t, i18n } = useTranslation();
  const { formatMoney } = useMoneyFormatter();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const [month, setMonth] = useState(currentMonthUtc);
  const isCurrentMonth = month === currentMonthUtc();
  const { data, isError, isPaused, refetch } = useBudgets(month);
  const budgets = data ?? EMPTY;
  const { refreshing, onRefresh } = useRefresh();
  const { spent, limit, metric } = useMemo(() => {
    const totals = budgets.reduce(
      (result, budget) => ({
        spent: result.spent + budget.spent,
        limit: result.limit + budget.limit,
      }),
      { spent: 0, limit: 0 },
    );

    return {
      ...totals,
      metric: totals.limit > 0 ? Math.round((totals.spent / totals.limit) * 100) : 0,
    };
  }, [budgets]);
  const retry = () => void refetch();
  const handleAddPress = () => router.push("/budget/new");
  const handlePreviousMonth = () => setMonth((value) => shiftMonth(value, -1));
  const handleNextMonth = () => setMonth((value) => shiftMonth(value, 1));
  const handleBudgetPress = useCallback(
    (budget: Budget) =>
      router.push({
        pathname: "/budget/[id]",
        params: { id: budget.id, month },
      }),
    [month],
  );

  return (
    <SafeAreaView edges={topEdges} className="flex-1 bg-bg">
      <View className="px-5 pt-3">
        <ScreenHeader
          eyebrow={t("budgets.monthPlan", { month: formatMonthYear(month, locale) })}
          title={t("budgets.title")}
          action={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("budgets.addAccessibility")}
              onPress={handleAddPress}
              className="h-10 w-10 items-center justify-center rounded-xl bg-accent-500 pressed:opacity-70">
              <Text className="text-xl font-bold text-navy-950">+</Text>
            </Pressable>
          }
        />
        <View className="flex-row items-center justify-between rounded-2xl border border-dark-border bg-dark-surface px-2 py-1">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("budgets.previousMonth")}
            onPress={handlePreviousMonth}
            className="h-10 w-10 items-center justify-center rounded-xl pressed:bg-navy-800">
            <Text className="text-xl text-dark-primary">‹</Text>
          </Pressable>
          <Text className="font-mono text-xs font-bold uppercase tracking-wide text-dark-primary">
            {formatMonthYear(month, locale)}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("budgets.nextMonth")}
            accessibilityState={{ disabled: isCurrentMonth }}
            disabled={isCurrentMonth}
            onPress={handleNextMonth}
            className="h-10 w-10 items-center justify-center rounded-xl pressed:bg-navy-800 disabled:opacity-30">
            <Text className="text-xl text-dark-primary">›</Text>
          </Pressable>
        </View>
      </View>
      {/* Without data there are no totals: zeros would read as real figures. */}
      {data ? (
        <FlashList
          data={budgets}
          keyExtractor={(budget) => budget.id}
          renderItem={({ item }) => (
            <BudgetRow budget={item} onPress={handleBudgetPress} />
          )}
          ItemSeparatorComponent={() => <View className="h-3" />}
          ListHeaderComponent={
            <View className="gap-6 pb-5 pt-5">
              <View className="flex-row gap-3">
                <MetricCard
                  label={t("budgets.totalPlanned")}
                  value={formatMoney(limit)}
                  detail={t("budgets.acrossCategories", { count: budgets.length })}
                />
                <MetricCard
                  label={t("budgets.spent")}
                  value={formatMoney(spent)}
                  detail={t("budgets.percentOfPlan", {
                    percent: formatNumber(metric, locale),
                  })}
                  tone="warning"
                />
              </View>
              <SectionHeader title={t("budgets.categoryBudgets")} />
            </View>
          }
          ListEmptyComponent={
            <Text className="px-2 py-8 text-center text-sm text-dark-tertiary">
              {t("budgets.empty")}
            </Text>
          }
          refreshing={refreshing}
          onRefresh={() => void onRefresh()}
          className="flex-1"
          contentContainerClassName="px-5 pb-8"
          showsVerticalScrollIndicator={false}
        />
      ) : (
        <View className="px-5">
          <LoadState failed={isError || isPaused} onRetry={retry} />
        </View>
      )}
    </SafeAreaView>
  );
}
