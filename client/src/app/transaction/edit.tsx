import { router, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { LoadState } from "@/components/load-state";
import { PaymentForm, type PaymentFormValues } from "@/components/payment-form";
import { edges } from "@/constants/theme";
import { formatInputNumber } from "@/features/finance/format";
import { useTransaction, useUpdateTransaction } from "@/features/finance/queries";

export default function EditTransactionScreen() {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: transaction, isPending, isError, refetch } = useTransaction(id);
  const updateTransaction = useUpdateTransaction();
  const handleBack = () => router.back();

  if (!transaction) {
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
        {isPending || isError ? (
          <LoadState failed={isError} onRetry={() => void refetch()} />
        ) : (
          <Text className="py-8 text-center text-sm text-dark-tertiary">
            {t("transaction.notFound")}
          </Text>
        )}
      </SafeAreaView>
    );
  }

  const handleSubmit = (values: PaymentFormValues) =>
    updateTransaction.mutate(
      {
        id: transaction.id,
        accountId: values.accountId,
        merchant: values.merchant,
        category: values.category,
        amount: values.category === "Income" ? values.amount : -values.amount,
      },
      { onSuccess: handleBack },
    );

  return (
    <PaymentForm
      kind="transaction"
      mode="edit"
      initial={{
        merchant: transaction.merchant,
        amount: formatInputNumber(Math.abs(transaction.amount), locale),
        category: transaction.category,
        accountId: transaction.accountId,
      }}
      isPending={updateTransaction.isPending}
      errorMessage={updateTransaction.isError ? t("newTransaction.saveFailed") : null}
      onSubmit={handleSubmit}
    />
  );
}
