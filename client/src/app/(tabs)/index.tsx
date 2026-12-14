import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { useMemo } from "react";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AccountRow } from "@/components/account-row";
import { BudgetRow } from "@/components/budget-row";
import { LoadState } from "@/components/load-state";
import { MetricCard } from "@/components/metric-card";
import { ScreenHeader } from "@/components/screen-header";
import { SectionHeader } from "@/components/section-header";
import { TransactionRow } from "@/components/transaction-row";
import { topEdges } from "@/constants/theme";
import { useAuthStore } from "@/features/auth/auth-store";
import { changeLabel } from "@/features/finance/change-label";
import {
  formatLongDate,
  formatNumber,
  getInitials,
} from "@/features/finance/format";
import {
  useAccounts,
  useBudgets,
  useInsights,
  useRecentTransactions,
  useRefresh,
} from "@/features/finance/queries";
import { useMoneyFormatter } from "@/features/finance/use-money-formatter";
import { translateCategory } from "@/i18n/labels";

const INSIGHT_DAYS = 30;
const EMPTY: never[] = [];

export default function DashboardScreen() {
  const { t, i18n } = useTranslation();
  const { formatMoney, formatSignedMoney } = useMoneyFormatter();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const now = new Date();
  const greetingKey =
    now.getHours() < 12
      ? "dashboard.goodMorning"
      : now.getHours() < 18
        ? "dashboard.goodAfternoon"
        : "dashboard.goodEvening";
  const displayName = useAuthStore((state) => state.user?.displayName ?? "");
  const { refreshing, onRefresh } = useRefresh();
  const accountsQuery = useAccounts();
  const transactionsQuery = useRecentTransactions(4);
  const budgetsQuery = useBudgets();
  const insightsQuery = useInsights(INSIGHT_DAYS);
  const accounts = accountsQuery.data ?? EMPTY;
  const transactions = transactionsQuery.data ?? EMPTY;
  const budgets = budgetsQuery.data ?? EMPTY;
  const insights = insightsQuery.data;
  const queries = [accountsQuery, transactionsQuery, budgetsQuery, insightsQuery];
  const loaded =
    accountsQuery.data !== undefined &&
    transactionsQuery.data !== undefined &&
    budgetsQuery.data !== undefined &&
    insights !== undefined;
  const failed = queries.some(
    (query) => query.data === undefined && (query.isError || query.isPaused),
  );
  const retry = () => {
    for (const query of queries) {
      if (query.data === undefined) void query.refetch();
    }
  };
  const hasAccounts = accounts.length > 0;
  const hasBudgets = budgets.length > 0;
  const totalBalance = useMemo(
    () => accounts.reduce((sum, account) => sum + account.balance, 0),
    [accounts],
  );
  const { budgetUsed, budgetLimit, focusBudget } = useMemo(
    () => ({
      budgetUsed: budgets.reduce((sum, budget) => sum + budget.spent, 0),
      budgetLimit: budgets.reduce((sum, budget) => sum + budget.limit, 0),
      // The budget closest to (or furthest over) its limit is the one to watch.
      focusBudget: budgets.reduce<(typeof budgets)[number] | undefined>(
        (worst, budget) =>
          !worst || budget.spent / budget.limit > worst.spent / worst.limit
            ? budget
            : worst,
        undefined,
      ),
    }),
    [budgets],
  );
  const focusPercent = focusBudget
    ? Math.round((focusBudget.spent / focusBudget.limit) * 100)
    : 0;
  const dashboardItems = useMemo(
    () => [
      ...accounts.slice(0, 3).map((account) => ({
        type: "account" as const,
        key: `account-${account.id}`,
        account,
      })),
      ...(focusBudget ? [{ type: "budget" as const, key: "budget" }] : []),
      { type: "activity-heading" as const, key: "activity-heading" },
      ...transactions.slice(0, 4).map((transaction) => ({
        type: "transaction" as const,
        key: `transaction-${transaction.id}`,
        transaction,
      })),
      ...(transactions.length === 0
        ? [{ type: "activity-empty" as const, key: "activity-empty" }]
        : []),
    ],
    [accounts, transactions, focusBudget],
  );
  const handleViewBudgets = () => router.navigate("/(tabs)/budgets");
  const handleAllTransactions = () => router.navigate("/(tabs)/transactions");
  const handleSeeAccounts = () => router.push("/accounts");

  return (
    <SafeAreaView edges={topEdges} className="flex-1 bg-bg">
      <View className="px-5 pb-7 pt-3">
        <ScreenHeader
          eyebrow={formatLongDate(now, locale)}
          title={t(greetingKey, { name: displayName.split(" ")[0] })}
          action={
            <View className="h-10 w-10 items-center justify-center rounded-xl border border-dark-border bg-dark-surface">
              <Text className="font-mono text-xs font-bold text-accent-500">
                {getInitials(displayName)}
              </Text>
            </View>
          }
        />
      </View>
      {/* Without data there are no figures: zeros would read as real ones. */}
      {loaded ? (
        <FlashList
          data={hasAccounts ? dashboardItems : []}
          keyExtractor={(item) => item.key}
          getItemType={(item) => item.type}
          renderItem={({ item, index }) => {
            if (item.type === "account") {
              return <AccountRow account={item.account} />;
            }
            if (item.type === "budget") {
              return (
                <View>
                  <SectionHeader
                    title={t("dashboard.budgetPulse")}
                    action={t("dashboard.viewBudgets")}
                    onAction={handleViewBudgets}
                  />
                  {focusBudget ? <BudgetRow budget={focusBudget} /> : null}
                  <Text className="mt-3 text-xs leading-5 text-dark-tertiary">
                    {focusBudget && focusPercent >= 80
                      ? t("dashboard.spendingStatus", {
                          category: translateCategory(t, focusBudget.category),
                          percent: formatNumber(focusPercent, locale),
                        })
                      : t("dashboard.spendingOnTrack")}
                  </Text>
                </View>
              );
            }
            if (item.type === "activity-heading") {
              return (
                <SectionHeader
                  title={t("dashboard.recentActivity")}
                  action={t("dashboard.allTransactions")}
                  onAction={handleAllTransactions}
                />
              );
            }
            if (item.type === "activity-empty") {
              return (
                <Text className="px-2 py-8 text-center text-sm text-dark-tertiary">
                  {t("dashboard.noTransactions")}
                </Text>
              );
            }
            const firstActivityRow =
              dashboardItems[index - 1]?.type === "activity-heading";
            const lastActivityRow = index === dashboardItems.length - 1;
            return (
              <View
                className={`border-x border-dark-border bg-dark-surface px-3 ${firstActivityRow ? "rounded-t-2xl border-t" : ""} ${lastActivityRow ? "rounded-b-2xl border-b" : ""}`}>
                <TransactionRow transaction={item.transaction} />
              </View>
            );
          }}
          ItemSeparatorComponent={({ leadingItem, trailingItem }) =>
            leadingItem.type === "account" && trailingItem.type === "account" ? (
              <View className="h-3" />
            ) : leadingItem.type === "activity-heading" ||
              (leadingItem.type === "transaction" &&
                trailingItem.type === "transaction") ? null : (
              <View className="h-7" />
            )
          }
          ListEmptyComponent={
            <Text className="px-2 py-8 text-center text-sm text-dark-tertiary">
              {t("accounts.empty")}
            </Text>
          }
          ListHeaderComponent={
            hasAccounts ? (
              <View className="gap-7 pb-7">
                <View className="rounded-3xl border border-accent-500/25 bg-accent-500/10 p-5">
                  <Text className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-accent-500">
                    {t("dashboard.totalNetWorth")}
                  </Text>
                  <Text className="mt-3 font-mono text-4xl font-bold tracking-tight text-dark-primary">
                    {formatMoney(totalBalance)}
                  </Text>
                  <View className="mt-4 flex-row items-center justify-between">
                    <Text className="text-xs text-dark-tertiary">
                      {t("dashboard.acrossAccounts", { count: accounts.length })}
                    </Text>
                    <Text
                      className={`font-mono text-xs font-bold ${insights.net >= 0 ? "text-accent-500" : "text-warning-500"}`}>
                      {t("dashboard.netChange", {
                        amount: formatSignedMoney(insights.net),
                        days: INSIGHT_DAYS,
                      })}
                    </Text>
                  </View>
                </View>
                <View className="flex-row gap-3">
                  <MetricCard
                    label={t("dashboard.spentThisMonth")}
                    value={formatMoney(insights.outflow)}
                    detail={changeLabel(
                      t,
                      locale,
                      insights.outflowChangePercent,
                      INSIGHT_DAYS,
                    )}
                    tone={
                      (insights.outflowChangePercent ?? 0) <= 0
                        ? "positive"
                        : "warning"
                    }
                  />
                  <MetricCard
                    label={t("dashboard.budgetRemaining")}
                    value={hasBudgets ? formatMoney(budgetLimit - budgetUsed) : "—"}
                    detail={
                      hasBudgets
                        ? t("dashboard.percentUsed", {
                            percent: formatNumber(
                              budgetLimit > 0
                                ? Math.round((budgetUsed / budgetLimit) * 100)
                                : 0,
                              locale,
                            ),
                          })
                        : t("budgets.empty")
                    }
                    tone="warning"
                  />
                </View>
                <SectionHeader
                  title={t("dashboard.accounts")}
                  action={t("dashboard.seeAll")}
                  onAction={handleSeeAccounts}
                />
              </View>
            ) : null
          }
          refreshing={refreshing}
          onRefresh={() => void onRefresh()}
          className="flex-1"
          contentContainerClassName="gap-0 px-5 pb-8"
          showsVerticalScrollIndicator={false}
        />
      ) : (
        <View className="px-5">
          <LoadState failed={failed} onRetry={retry} />
        </View>
      )}
    </SafeAreaView>
  );
}
