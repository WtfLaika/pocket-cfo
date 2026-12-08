import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { useState } from "react";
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

import { PrimaryButton } from "@/components/primary-button";
import { newTransactionCategories } from "@/constants/screens";
import { edges } from "@/constants/theme";
import { parseLocalizedNumber } from "@/features/finance/format";
import { selectCurrency, useAuthStore } from "@/features/auth/auth-store";
import { majorToMinor } from "@/features/finance/mappers";
import { useAccounts, useCreateTransaction } from "@/features/finance/queries";
import type { TransactionCategory } from "@/features/finance/types";
import { useAppColors } from "@/hooks/use-app-colors";
import { translateCategory } from "@/i18n/labels";

export default function NewTransactionScreen() {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const colors = useAppColors();
  const accounts = useAccounts().data ?? [];
  const createTransaction = useCreateTransaction();
  const currency = useAuthStore(selectCurrency);
  const [merchant, setMerchant] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<TransactionCategory>("Groceries");
  const [accountId, setAccountId] = useState<string | null>(null);
  const selectedAccountId = accountId ?? accounts[0]?.id ?? null;
  const parsedAmount = parseLocalizedNumber(amount, locale);
  const isIncome = category === "Income";
  // Whole minor units only: "0.001" would round to zero and be rejected.
  const canSave =
    merchant.trim().length > 0 &&
    Number.isFinite(parsedAmount) &&
    majorToMinor(parsedAmount, currency) > 0 &&
    selectedAccountId !== null &&
    !createTransaction.isPending;

  const save = () => {
    if (!canSave || selectedAccountId === null) return;
    createTransaction.mutate(
      {
        accountId: selectedAccountId,
        merchant: merchant.trim(),
        category,
        amount: isIncome ? parsedAmount : -parsedAmount,
      },
      { onSuccess: () => router.replace("/(tabs)/transactions") },
    );
  };
  const handleBack = () => router.back();
  const getCategoryPressHandler = (value: TransactionCategory) => () =>
    setCategory(value);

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
            {t("newTransaction.title")}
          </Text>
          <View className="w-10" />
        </View>
        {/* Scrolls only when the keyboard leaves too little room for the form. */}
        <ScrollView
          className="flex-1"
          contentContainerClassName="gap-4 py-4"
          alwaysBounceVertical={false}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View>
            <Text className="text-2xl font-semibold text-dark-primary">
              {t(isIncome ? "newTransaction.addIncome" : "newTransaction.addExpense")}
            </Text>
          </View>
          <View className="gap-2">
            <Text className="font-mono text-[11px] font-bold uppercase tracking-[1.2px] text-dark-tertiary">
              {t("newTransaction.merchant")}
            </Text>
            <TextInput
              value={merchant}
              onChangeText={setMerchant}
              placeholder={t("newTransaction.merchantPlaceholder")}
              placeholderTextColor={colors.placeholder}
              className="rounded-2xl border border-dark-border bg-dark-surface min-h-[52px] px-4 py-3 text-[16px] text-dark-primary"
            />
          </View>
          <View className="gap-2">
            <Text className="font-mono text-[11px] font-bold uppercase tracking-[1.2px] text-dark-tertiary">
              {t("newTransaction.amount")}
            </Text>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholder={t("newTransaction.amountPlaceholder")}
              placeholderTextColor={colors.placeholder}
              className="rounded-2xl border border-dark-border bg-dark-surface min-h-[52px] px-4 py-3 font-mono text-[16px] text-dark-primary"
            />
          </View>
          <View className="gap-3">
            <Text className="font-mono text-[11px] font-bold uppercase tracking-[1.2px] text-dark-tertiary">
              {t("newTransaction.category")}
            </Text>
            <FlashList
              horizontal
              data={newTransactionCategories}
              keyExtractor={(item) => item}
              renderItem={({ item }) => (
                <Pressable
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
          </View>
          <View className="gap-3">
            <Text className="font-mono text-[11px] font-bold uppercase tracking-[1.2px] text-dark-tertiary">
              {t("newTransaction.account")}
            </Text>
            {accounts.length === 0 ? (
              <Text className="text-sm text-dark-tertiary">
                {t("newTransaction.noAccounts")}
              </Text>
            ) : (
              <FlashList
                horizontal
                data={accounts}
                extraData={selectedAccountId}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => (
                  <Pressable
                    onPress={() => setAccountId(item.id)}
                    className={`rounded-full border px-4 py-2.5 ${selectedAccountId === item.id ? "border-accent-500 bg-accent-500/15" : "border-dark-border bg-dark-surface"}`}>
                    <Text
                      className={`font-mono text-[11px] font-bold ${selectedAccountId === item.id ? "text-accent-500" : "text-dark-tertiary"}`}>
                      {item.name}
                    </Text>
                  </Pressable>
                )}
                contentContainerClassName="gap-2"
              keyboardShouldPersistTaps="handled"
                showsHorizontalScrollIndicator={false}
              />
            )}
          </View>
        </ScrollView>
        <View className="gap-3 pb-4 pt-2">
          {createTransaction.isError ? (
            <Text accessibilityRole="alert" className="text-sm text-danger-500">
              {t("newTransaction.saveFailed")}
            </Text>
          ) : null}
          <PrimaryButton
            title={t("common.saveTransaction")}
            onPress={save}
            disabled={!canSave}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
