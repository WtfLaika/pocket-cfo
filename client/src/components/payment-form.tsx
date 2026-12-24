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

import { DateField } from "@/components/date-field";
import { PrimaryButton } from "@/components/primary-button";
import { SwitchRow } from "@/components/switch-row";
import { paymentCategories, recurringCadences } from "@/constants/screens";
import { edges } from "@/constants/theme";
import { selectCurrency, useAuthStore } from "@/features/auth/auth-store";
import { parseLocalizedNumber } from "@/features/finance/format";
import { majorToMinor } from "@/features/finance/mappers";
import { useAccounts } from "@/features/finance/queries";
import { addCadence } from "@/features/finance/recurrence";
import type {
  RecurringCadence,
  TransactionCategory,
} from "@/features/finance/types";
import { useAppColors } from "@/hooks/use-app-colors";
import { translateCategory } from "@/i18n/labels";

export interface PaymentFormValues {
  merchant: string;
  /** Positive, in major units; the caller applies the sign from the category. */
  amount: number;
  category: TransactionCategory;
  accountId: string;
  /** Set when the payment repeats: how often, and the day the next one is due. */
  recurring: { cadence: RecurringCadence; date: Date } | null;
}

export interface PaymentFormInitial {
  merchant: string;
  /** Text as it should appear in the input. */
  amount: string;
  category: TransactionCategory;
  accountId: string | null;
  cadence?: RecurringCadence;
  date?: Date;
}

interface PaymentFormProps {
  /**
   * `transaction`: a payment that already happened, with a switch to repeat it.
   * `recurring`: a scheduled payment, always repeating.
   */
  kind: "transaction" | "recurring";
  mode: "create" | "edit";
  initial?: PaymentFormInitial;
  isPending: boolean;
  errorMessage: string | null;
  onSubmit: (values: PaymentFormValues) => void;
}

function startOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function startOfTomorrow() {
  const today = startOfToday();
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
}

const labelClass =
  "font-mono text-[11px] font-bold uppercase tracking-[1.2px] text-dark-tertiary";
const inputClass =
  "min-h-[52px] rounded-2xl border border-dark-border bg-dark-surface px-4 py-3 text-[16px] text-dark-primary";
const amountInputClass =
  "min-h-[52px] rounded-2xl border border-dark-border bg-dark-surface px-4 py-3 font-mono text-[16px] text-dark-primary";

/** One form for creating and editing transactions and recurring payments. */
export function PaymentForm({
  kind,
  mode,
  initial,
  isPending,
  errorMessage,
  onSubmit,
}: PaymentFormProps) {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const colors = useAppColors();
  const currency = useAuthStore(selectCurrency);
  const accounts = useAccounts().data ?? [];
  const isRecurring = kind === "recurring";
  const [merchant, setMerchant] = useState(initial?.merchant ?? "");
  const [amount, setAmount] = useState(initial?.amount ?? "");
  const [category, setCategory] = useState<TransactionCategory>(
    initial?.category ?? (isRecurring ? "Subscriptions" : "Groceries"),
  );
  const [accountId, setAccountId] = useState<string | null>(
    initial?.accountId ?? null,
  );
  const [repeat, setRepeat] = useState(false);
  const [cadence, setCadence] = useState<RecurringCadence>(
    initial?.cadence ?? "monthly",
  );
  const [pickedDate, setPickedDate] = useState<Date | null>(initial?.date ?? null);

  const selectedAccountId = accountId ?? accounts[0]?.id ?? null;
  const parsedAmount = parseLocalizedNumber(amount, locale);
  const isIncome = category === "Income";
  // A transaction that repeats was paid today, so its next payment is a cadence away.
  const today = startOfToday();
  const earliestDate = isRecurring ? today : startOfTomorrow();
  const date =
    pickedDate ?? (isRecurring ? today : addCadence(today, cadence));
  const canRepeat = !isRecurring && mode === "create";
  const showSchedule = isRecurring || (canRepeat && repeat);
  // Whole minor units only: "0.001" would round to zero and be rejected.
  const canSave =
    merchant.trim().length > 0 &&
    Number.isFinite(parsedAmount) &&
    majorToMinor(parsedAmount, currency) > 0 &&
    selectedAccountId !== null &&
    !isPending;

  const handleSubmit = () => {
    if (!canSave || selectedAccountId === null) return;
    onSubmit({
      merchant: merchant.trim(),
      amount: parsedAmount,
      category,
      accountId: selectedAccountId,
      recurring: showSchedule ? { cadence, date } : null,
    });
  };
  const handleBack = () => router.back();

  const title = isRecurring
    ? t(mode === "create" ? "recurring.newTitle" : "recurring.editTitle")
    : t(mode === "create" ? "newTransaction.title" : "newTransaction.editTitle");
  const heading = isRecurring
    ? t(mode === "create" ? "recurring.createHeading" : "recurring.editHeading")
    : mode === "edit"
      ? t("newTransaction.editHeading")
      : t(isIncome ? "newTransaction.addIncome" : "newTransaction.addExpense");
  const nameLabel = t(isRecurring ? "recurring.name" : "newTransaction.merchant");
  const submitLabel = isRecurring
    ? t(mode === "create" ? "recurring.create" : "recurring.save")
    : t("common.saveTransaction");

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
            {title}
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
          <Text className="text-2xl font-semibold text-dark-primary">
            {heading}
          </Text>
          <View className="gap-2">
            <Text className={labelClass}>{nameLabel}</Text>
            <TextInput
              accessibilityLabel={nameLabel}
              value={merchant}
              onChangeText={setMerchant}
              placeholder={t(
                isRecurring
                  ? "recurring.namePlaceholder"
                  : "newTransaction.merchantPlaceholder",
              )}
              placeholderTextColor={colors.placeholder}
              maxLength={120}
              className={inputClass}
            />
          </View>
          <View className="gap-2">
            <Text className={labelClass}>{t("newTransaction.amount")}</Text>
            <TextInput
              accessibilityLabel={t("newTransaction.amount")}
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholder={t("newTransaction.amountPlaceholder")}
              placeholderTextColor={colors.placeholder}
              className={amountInputClass}
            />
          </View>
          <View className="gap-3">
            <Text className={labelClass}>{t("newTransaction.category")}</Text>
            <FlashList
              horizontal
              data={paymentCategories}
              extraData={category}
              keyExtractor={(item) => item}
              renderItem={({ item }) => (
                <Chip
                  label={translateCategory(t, item)}
                  selected={category === item}
                  onPress={() => setCategory(item)}
                />
              )}
              contentContainerClassName="gap-2"
              keyboardShouldPersistTaps="handled"
              showsHorizontalScrollIndicator={false}
            />
          </View>
          <View className="gap-3">
            <Text className={labelClass}>{t("newTransaction.account")}</Text>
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
                  <Chip
                    label={item.name}
                    selected={selectedAccountId === item.id}
                    onPress={() => setAccountId(item.id)}
                  />
                )}
                contentContainerClassName="gap-2"
                keyboardShouldPersistTaps="handled"
                showsHorizontalScrollIndicator={false}
              />
            )}
          </View>
          {canRepeat ? (
            <SwitchRow
              label={t("recurring.repeat")}
              hint={t("recurring.repeatHint")}
              value={repeat}
              onValueChange={setRepeat}
            />
          ) : null}
          {showSchedule ? (
            <>
              <View className="gap-3">
                <Text className={labelClass}>{t("recurring.frequency")}</Text>
                <FlashList
                  horizontal
                  data={recurringCadences}
                  extraData={cadence}
                  keyExtractor={(item) => item}
                  renderItem={({ item }) => (
                    <Chip
                      label={t(`recurring.cadence.${item}`)}
                      selected={cadence === item}
                      onPress={() => setCadence(item)}
                    />
                  )}
                  contentContainerClassName="gap-2"
                  keyboardShouldPersistTaps="handled"
                  showsHorizontalScrollIndicator={false}
                />
              </View>
              <DateField
                label={t(
                  isRecurring && mode === "create"
                    ? "recurring.firstDate"
                    : "recurring.nextDate",
                )}
                value={date}
                onChange={setPickedDate}
                minimumDate={earliestDate}
              />
              <Text className="text-xs leading-5 text-dark-tertiary">
                {t(isRecurring ? "recurring.dateHint" : "recurring.repeatDateHint")}
              </Text>
            </>
          ) : null}
        </ScrollView>
        <View className="gap-3 pb-4 pt-2">
          {errorMessage ? (
            <Text accessibilityRole="alert" className="text-sm text-danger-500">
              {errorMessage}
            </Text>
          ) : null}
          <PrimaryButton
            title={submitLabel}
            onPress={handleSubmit}
            disabled={!canSave}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      className={`rounded-full border px-4 py-2.5 ${selected ? "border-accent-500 bg-accent-500/15" : "border-dark-border bg-dark-surface"}`}>
      <Text
        className={`font-mono text-[11px] font-bold ${selected ? "text-accent-500" : "text-dark-tertiary"}`}>
        {label}
      </Text>
    </Pressable>
  );
}
