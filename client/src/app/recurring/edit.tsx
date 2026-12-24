import { router, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { LoadState } from "@/components/load-state";
import { PaymentForm, type PaymentFormValues } from "@/components/payment-form";
import { edges } from "@/constants/theme";
import {
  formatInputNumber,
  fromDateOnly,
  toDateOnly,
} from "@/features/finance/format";
import { useRecurring, useUpdateRecurring } from "@/features/finance/queries";

export default function EditRecurringScreen() {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, isError, isPaused, refetch } = useRecurring();
  const updateRecurring = useUpdateRecurring();
  const payment = data?.find(
    (item) => item.id === id && item.source === "scheduled",
  );
  const handleBack = () => router.back();

  if (!payment) {
    return (
      <SafeAreaView edges={edges} className="flex-1 bg-bg px-5">
        <View className="flex-row items-center pb-4 pt-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("common.back")}
            onPress={handleBack}
            className="h-10 w-10 items-center justify-center rounded-xl border border-dark-border bg-dark-surface">
            <Text className="text-xl text-dark-primary">‹</Text>
          </Pressable>
        </View>
        {data ? (
          <Text className="py-8 text-center text-sm text-dark-tertiary">
            {t("recurring.notFound")}
          </Text>
        ) : (
          <LoadState failed={isError || isPaused} onRetry={() => void refetch()} />
        )}
      </SafeAreaView>
    );
  }

  const initialDate = fromDateOnly(payment.nextDate);
  const handleSubmit = ({ recurring, ...values }: PaymentFormValues) => {
    if (!recurring) return;
    const nextDate = toDateOnly(recurring.date);
    updateRecurring.mutate(
      {
        id: payment.id,
        accountId: values.accountId,
        merchant: values.merchant,
        category: values.category,
        amount: values.category === "Income" ? values.amount : -values.amount,
        // Either of these restarts the schedule, so only send what changed.
        cadence:
          recurring.cadence !== payment.cadence ? recurring.cadence : undefined,
        nextDate: nextDate !== toDateOnly(initialDate) ? nextDate : undefined,
      },
      { onSuccess: handleBack },
    );
  };
  const errorMessage = updateRecurring.isError ? t("recurring.saveFailed") : null;

  return (
    <PaymentForm
      kind="recurring"
      mode="edit"
      initial={{
        merchant: payment.merchant,
        amount: formatInputNumber(payment.amount, locale),
        category: payment.category,
        accountId: payment.accountId,
        cadence: payment.cadence,
        date: initialDate,
      }}
      isPending={updateRecurring.isPending}
      errorMessage={errorMessage}
      onSubmit={handleSubmit}
    />
  );
}
