import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { LoadState } from "@/components/load-state";
import { PrimaryButton } from "@/components/primary-button";
import { budgetCategories } from "@/constants/screens";
import { edges } from "@/constants/theme";
import { selectCurrency, useAuthStore } from "@/features/auth/auth-store";
import { parseLocalizedNumber } from "@/features/finance/format";
import { majorToMinor } from "@/features/finance/mappers";
import { useBudgets, useCreateBudget } from "@/features/finance/queries";
import type { TransactionCategory } from "@/features/finance/types";
import { useAppColors } from "@/hooks/use-app-colors";
import { translateCategory } from "@/i18n/labels";
import { ApiError } from "@/lib/api";

export default function NewBudgetScreen() {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const colors = useAppColors();
  const currency = useAuthStore(selectCurrency);
  const { data: budgets, isError, isPaused, refetch } = useBudgets();
  const createBudget = useCreateBudget();
  const [limit, setLimit] = useState("");
  const [chosen, setChosen] = useState<TransactionCategory | null>(null);

  // One budget per category: only offer the ones that don't have one yet.
  const taken = new Set(budgets?.map((budget) => budget.category));
  const available = budgetCategories.filter((category) => !taken.has(category));
  const category =
    chosen !== null && available.includes(chosen) ? chosen : (available[0] ?? null);
  const parsedLimit = parseLocalizedNumber(limit, locale);
  const canSave =
    category !== null &&
    Number.isFinite(parsedLimit) &&
    majorToMinor(parsedLimit, currency) > 0 &&
    !createBudget.isPending;

  const save = () => {
    if (!canSave || category === null) return;
    createBudget.mutate(
      { category, limit: parsedLimit },
      { onSuccess: () => router.back() },
    );
  };
  const handleBack = () => router.back();
  const getCategoryPressHandler = (value: TransactionCategory) => () =>
    setChosen(value);
  const saveError =
    createBudget.error instanceof ApiError && createBudget.error.status === 409
      ? t("budgets.alreadyExists")
      : t("budgets.saveFailed");

  return (
    <SafeAreaView edges={edges} className="flex-1 bg-bg">
      <KeyboardAvoidingView
        className="flex-1 px-5"
        behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <View className="flex-row items-center justify-between pt-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("common.back")}
            onPress={handleBack}
            className="h-10 w-10 items-center justify-center rounded-xl border border-dark-border bg-dark-surface">
            <Text className="text-xl text-dark-primary">‹</Text>
          </Pressable>
          <Text className="font-mono text-xs font-bold uppercase tracking-[1.5px] text-dark-tertiary">
            {t("budgets.newTitle")}
          </Text>
          <View className="w-10" />
        </View>
        {budgets ? (
          <>
            <ScrollView
              className="flex-1"
              contentContainerClassName="gap-4 py-4"
              alwaysBounceVertical={false}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              <Text className="text-2xl font-semibold text-dark-primary">
                {t("budgets.createHeading")}
              </Text>
              <View className="gap-3">
                <Text className="font-mono text-[11px] font-bold uppercase tracking-[1.2px] text-dark-tertiary">
                  {t("budgets.category")}
                </Text>
                {available.length === 0 ? (
                  <Text className="text-sm text-dark-tertiary">
                    {t("budgets.allBudgeted")}
                  </Text>
                ) : (
                  <FlashList
                    horizontal
                    data={available}
                    extraData={category}
                    keyExtractor={(item) => item}
                    renderItem={({ item }) => (
                      <Pressable
                        accessibilityRole="radio"
                        accessibilityState={{ selected: category === item }}
                        onPress={getCategoryPressHandler(item)}
                        className={`rounded-full border px-4 py-2.5 ${category === item ? "border-accent-500 bg-accent-500/15" : "border-dark-border bg-dark-surface"}`}>
                        <Text
                          className={`font-mono text-[11px] font-bold ${category === item ? "text-accent-500" : "text-dark-tertiary"}`}>
                          {translateCategory(t, item)}
                        </Text>
                      </Pressable>
                    )}
                    contentContainerClassName="gap-2"
                    keyboardShouldPersistTaps="handled"
                    showsHorizontalScrollIndicator={false}
                  />
                )}
              </View>
              <View className="gap-2">
                <Text className="font-mono text-[11px] font-bold uppercase tracking-[1.2px] text-dark-tertiary">
                  {t("budgets.limit")}
                </Text>
                <TextInput
                  accessibilityLabel={t("budgets.limit")}
                  value={limit}
                  onChangeText={setLimit}
                  keyboardType="decimal-pad"
                  placeholder={t("budgets.limitPlaceholder")}
                  placeholderTextColor={colors.placeholder}
                  className="min-h-[52px] rounded-2xl border border-dark-border bg-dark-surface px-4 py-3 font-mono text-[16px] text-dark-primary"
                />
              </View>
            </ScrollView>
            <View className="gap-3 pb-4 pt-2">
              {createBudget.isError ? (
                <Text accessibilityRole="alert" className="text-sm text-danger-500">
                  {saveError}
                </Text>
              ) : null}
              <PrimaryButton
                title={t("budgets.create")}
                onPress={save}
                disabled={!canSave}
              />
            </View>
          </>
        ) : (
          <LoadState failed={isError || isPaused} onRetry={() => void refetch()} />
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
