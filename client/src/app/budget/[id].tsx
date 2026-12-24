import { FlashList } from "@shopify/flash-list";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { LoadState } from "@/components/load-state";
import { PrimaryButton } from "@/components/primary-button";
import { ProgressBar } from "@/components/progress-bar";
import { SectionHeader } from "@/components/section-header";
import { TransactionRow } from "@/components/transaction-row";
import { edges } from "@/constants/theme";
import { selectCurrency, useAuthStore } from "@/features/auth/auth-store";
import {
  formatInputNumber,
  formatMonthYear,
  formatNumber,
  parseLocalizedNumber,
} from "@/features/finance/format";
import { majorToMinor, toApiCategory } from "@/features/finance/mappers";
import {
  currentMonthUtc,
  isValidMonth,
  monthRangeIso,
} from "@/features/finance/month";
import {
  useBudgets,
  useDeleteBudget,
  useTransactions,
  useUpdateBudget,
} from "@/features/finance/queries";
import { useMoneyFormatter } from "@/features/finance/use-money-formatter";
import { useAppColors } from "@/hooks/use-app-colors";
import { translateCategory } from "@/i18n/labels";

export default function BudgetDetailScreen() {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const colors = useAppColors();
  const currency = useAuthStore(selectCurrency);
  const { formatMoney } = useMoneyFormatter();
  const params = useLocalSearchParams<{ id: string; month?: string }>();
  const month = isValidMonth(params.month) ? params.month : currentMonthUtc();
  const { data: budgets, isError, isPaused, refetch: refetchBudgets } = useBudgets(month);
  const budget = budgets?.find((item) => item.id === params.id);
  const updateBudget = useUpdateBudget();
  const deleteBudget = useDeleteBudget();
  const [limitInput, setLimitInput] = useState<string | null>(null);

  // The month's expenses in this budget's category. Held back until the budget loads.
  const category = budget?.category;
  const filters = {
    category: category ? toApiCategory(category) : undefined,
    type: "expense" as const,
    limit: 20,
    ...monthRangeIso(month),
  };
  const {
    data: transactions,
    isPending: transactionsPending,
    isError: transactionsError,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    refetch: refetchTransactions,
  } = useTransactions(filters, { enabled: budget !== undefined });

  const handleBack = () => router.back();
  const getTransactionPressHandler = (id: string) => () =>
    router.push(`/transaction/${id}`);

  const header = (
    <View className="flex-row items-center justify-between pb-4 pt-3">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("common.back")}
        onPress={handleBack}
        className="h-10 w-10 items-center justify-center rounded-xl border border-dark-border bg-dark-surface">
        <Text className="text-xl text-dark-primary">‹</Text>
      </Pressable>
      <Text
        accessibilityRole="header"
        className="font-mono text-xs font-bold uppercase tracking-[1.5px] text-dark-tertiary">
        {budget ? translateCategory(t, budget.category) : t("navigation.budgets")}
      </Text>
      <View className="w-10" />
    </View>
  );

  if (!budgets) {
    return (
      <SafeAreaView edges={edges} className="flex-1 bg-bg px-5">
        {header}
        <LoadState
          failed={isError || isPaused}
          onRetry={() => void refetchBudgets()}
        />
      </SafeAreaView>
    );
  }

  if (!budget) {
    return (
      <SafeAreaView edges={edges} className="flex-1 bg-bg px-5">
        {header}
        <Text className="py-8 text-center text-sm text-dark-tertiary">
          {t("budgets.notFound")}
        </Text>
      </SafeAreaView>
    );
  }

  const progress = budget.limit > 0 ? budget.spent / budget.limit : 0;
  const remaining = budget.limit - budget.spent;
  const danger = progress >= 0.9;
  const limitText = limitInput ?? formatInputNumber(budget.limit, locale);
  const parsedLimit = parseLocalizedNumber(limitText, locale);
  const limitMinor = Number.isFinite(parsedLimit)
    ? majorToMinor(parsedLimit, currency)
    : 0;
  const canSaveLimit =
    limitMinor > 0 &&
    limitMinor !== majorToMinor(budget.limit, currency) &&
    !updateBudget.isPending;

  const saveLimit = () => {
    if (!canSaveLimit) return;
    updateBudget.mutate(
      { id: budget.id, limit: parsedLimit },
      { onSuccess: () => setLimitInput(null) },
    );
  };
  const handleDelete = () =>
    Alert.alert(t("budgets.deleteTitle"), t("budgets.deleteBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.delete"),
        style: "destructive",
        onPress: () =>
          deleteBudget.mutate(budget.id, {
            onSuccess: handleBack,
            onError: () => Alert.alert(t("budgets.deleteFailed")),
          }),
      },
    ]);

  return (
    <SafeAreaView edges={edges} className="flex-1 bg-bg">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <FlashList
          data={transactions ?? []}
          keyExtractor={(transaction) => transaction.id}
          keyboardShouldPersistTaps="handled"
          onEndReached={() => {
            if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
          }}
          onEndReachedThreshold={0.5}
          renderItem={({ item }) => (
            <TransactionRow
              transaction={item}
              onPress={getTransactionPressHandler(item.id)}
            />
          )}
          ItemSeparatorComponent={() => <View className="h-1" />}
          ListHeaderComponent={
            <View className="gap-5 pb-5">
              {header}
              <View className="rounded-3xl border border-dark-border bg-dark-surface p-5">
                <Text className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-dark-tertiary">
                  {formatMonthYear(month, locale)}
                </Text>
                <Text className="mt-3 font-mono text-3xl font-bold text-dark-primary">
                  {formatMoney(budget.spent)}
                </Text>
                <Text className="mt-1 text-sm text-dark-tertiary">
                  {t("budgets.amountOf", {
                    spent: formatMoney(budget.spent),
                    limit: formatMoney(budget.limit),
                  })}
                </Text>
                <View className="mt-4">
                  <ProgressBar
                    value={progress}
                    color={danger ? "bg-danger-500" : "bg-accent-500"}
                  />
                </View>
                <View className="mt-3 flex-row items-center justify-between">
                  <Text
                    className={`text-sm font-semibold ${remaining < 0 ? "text-danger-500" : "text-dark-primary"}`}>
                    {remaining < 0
                      ? t("budgets.overBy", { amount: formatMoney(-remaining) })
                      : t("budgets.remaining", { amount: formatMoney(remaining) })}
                  </Text>
                  <Text
                    className={`font-mono text-xs font-bold ${danger ? "text-danger-500" : "text-dark-tertiary"}`}>
                    {formatNumber(Math.round(progress * 100), locale)}%
                  </Text>
                </View>
              </View>
              <View className="gap-3">
                <Text className="font-mono text-[11px] font-bold uppercase tracking-[1.2px] text-dark-tertiary">
                  {t("budgets.limit")}
                </Text>
                <TextInput
                  accessibilityLabel={t("budgets.limit")}
                  value={limitText}
                  onChangeText={setLimitInput}
                  keyboardType="decimal-pad"
                  placeholderTextColor={colors.placeholder}
                  className="min-h-[52px] rounded-2xl border border-dark-border bg-dark-surface px-4 py-3 font-mono text-[16px] text-dark-primary"
                />
                <Text className="text-xs text-dark-tertiary">
                  {t("budgets.limitAppliesToAll")}
                </Text>
                {updateBudget.isError ? (
                  <Text accessibilityRole="alert" className="text-sm text-danger-500">
                    {t("budgets.saveFailed")}
                  </Text>
                ) : null}
                <PrimaryButton
                  title={t("budgets.saveLimit")}
                  onPress={saveLimit}
                  disabled={!canSaveLimit}
                />
                <Pressable
                  accessibilityRole="button"
                  disabled={deleteBudget.isPending}
                  onPress={handleDelete}
                  className="min-h-[48px] items-center justify-center rounded-2xl bg-danger-500/15 pressed:opacity-70 disabled:opacity-50">
                  <Text className="font-mono text-xs font-bold text-danger-500">
                    {t("common.delete")}
                  </Text>
                </Pressable>
              </View>
              <SectionHeader
                title={t("budgets.transactionsIn", {
                  month: formatMonthYear(month, locale),
                })}
              />
            </View>
          }
          ListEmptyComponent={
            transactionsPending ? (
              <ActivityIndicator
                accessibilityLabel={t("common.loading")}
                className="py-8"
                color={colors.accent}
              />
            ) : transactionsError ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => void refetchTransactions()}
                className="py-8">
                <Text className="text-center text-sm text-danger-500">
                  {t("common.loadFailed")} {t("common.retry")}
                </Text>
              </Pressable>
            ) : (
              <Text className="px-2 py-8 text-center text-sm text-dark-tertiary">
                {t("budgets.noTransactions")}
              </Text>
            )
          }
          contentContainerClassName="px-5 pb-8"
          showsVerticalScrollIndicator={false}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
