import { FlashList } from "@shopify/flash-list";
import { useTranslation } from "react-i18next";
import { useMemo } from "react";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AccountRow } from "@/components/account-row";
import { BudgetRow } from "@/components/budget-row";
import { MetricCard } from "@/components/metric-card";
import { ScreenHeader } from "@/components/screen-header";
import { SectionHeader } from "@/components/section-header";
import { TransactionRow } from "@/components/transaction-row";
import { topEdges } from "@/constants/theme";
import {
  formatLongDate,
  formatMonthShort,
  formatNumber,
} from "@/features/finance/format";
import { useFinanceStore } from "@/features/finance/store";
import { useMoneyFormatter } from "@/features/finance/use-money-formatter";
import { translateCategory } from "@/i18n/labels";

export default function DashboardScreen() {
  const { t, i18n } = useTranslation();
  const { formatMoney } = useMoneyFormatter();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const now = new Date();
  const previousMonth = formatMonthShort(
    new Date(now.getFullYear(), now.getMonth() - 1, 1),
    locale,
  );
  const greetingKey =
    now.getHours() < 12
      ? "dashboard.goodMorning"
      : now.getHours() < 18
        ? "dashboard.goodAfternoon"
        : "dashboard.goodEvening";
  const accounts = useFinanceStore((state) => state.accounts);
  const transactions = useFinanceStore((state) => state.transactions);
  const budgets = useFinanceStore((state) => state.budgets);
  const totalBalance = useMemo(
    () => accounts.reduce((sum, account) => sum + account.balance, 0),
    [accounts],
  );
  const monthlySpend = useMemo(
    () =>
      Math.abs(
        transactions
          .filter((transaction) => transaction.amount < 0)
          .reduce((sum, transaction) => sum + transaction.amount, 0),
      ),
    [transactions],
  );
  const { budgetUsed, budgetLimit } = useMemo(
    () => ({
      budgetUsed: budgets.reduce((sum, budget) => sum + budget.spent, 0),
      budgetLimit: budgets.reduce((sum, budget) => sum + budget.limit, 0),
    }),
    [budgets],
  );
  const dashboardItems = useMemo(
    () => [
      ...accounts.slice(0, 3).map((account) => ({
        type: "account" as const,
        key: `account-${account.id}`,
        account,
      })),
      { type: "budget" as const, key: "budget" },
      { type: "activity-heading" as const, key: "activity-heading" },
      ...transactions.slice(0, 4).map((transaction) => ({
        type: "transaction" as const,
        key: `transaction-${transaction.id}`,
        transaction,
      })),
    ],
    [accounts, transactions],
  );

  return (
    <SafeAreaView edges={topEdges} className="flex-1 bg-bg">
      <View className="px-5 pb-7 pt-3">
        <ScreenHeader
          eyebrow={formatLongDate(now, locale)}
          title={t(greetingKey, { name: "Alex" })}
          action={
            <View className="h-10 w-10 items-center justify-center rounded-xl border border-dark-border bg-dark-surface">
              <Text className="font-mono text-xs font-bold text-accent-500">
                AC
              </Text>
            </View>
          }
        />
      </View>
      <FlashList
        data={dashboardItems}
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
                />
                <BudgetRow budget={budgets[0]} />
                <Text className="mt-3 text-xs leading-5 text-dark-tertiary">
                  {t("dashboard.spendingStatus", {
                    category: translateCategory(t, budgets[0].category),
                  })}
                </Text>
              </View>
            );
          }
          if (item.type === "activity-heading") {
            return (
              <SectionHeader
                title={t("dashboard.recentActivity")}
                action={t("dashboard.allTransactions")}
              />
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
        ListHeaderComponent={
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
                  <Text className="font-mono text-xs font-bold text-accent-500">
                    {t("dashboard.monthlyChange", {
                      percent: formatNumber(4.8, locale, 1),
                  })}
                </Text>
              </View>
            </View>
            <View className="flex-row gap-3">
              <MetricCard
                label={t("dashboard.spentThisMonth")}
                value={formatMoney(monthlySpend)}
                detail={t("dashboard.vsLastMonth", {
                  direction: "↓",
                  percent: formatNumber(12, locale),
                  month: previousMonth,
                })}
                tone="positive"
              />
              <MetricCard
                label={t("dashboard.budgetRemaining")}
                value={formatMoney(budgetLimit - budgetUsed)}
                detail={t("dashboard.percentUsed", {
                  percent: formatNumber(
                    Math.round((budgetUsed / budgetLimit) * 100),
                    locale,
                  ),
                })}
                tone="warning"
              />
            </View>
            <SectionHeader
              title={t("dashboard.accounts")}
              action={t("dashboard.seeAll")}
            />
          </View>
        }
        className="flex-1"
        contentContainerClassName="gap-0 px-5 pb-8"
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
}
