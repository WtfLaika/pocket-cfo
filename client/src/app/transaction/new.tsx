import { router } from "expo-router";
import { useTranslation } from "react-i18next";

import { PaymentForm, type PaymentFormValues } from "@/components/payment-form";
import { toDateOnly } from "@/features/finance/format";
import { useCreateTransaction } from "@/features/finance/queries";

export default function NewTransactionScreen() {
  const { t } = useTranslation();
  const createTransaction = useCreateTransaction();

  const handleSubmit = (values: PaymentFormValues) =>
    createTransaction.mutate(
      {
        accountId: values.accountId,
        merchant: values.merchant,
        category: values.category,
        amount: values.category === "Income" ? values.amount : -values.amount,
        recurring: values.recurring
          ? {
              cadence: values.recurring.cadence,
              nextDate: toDateOnly(values.recurring.date),
            }
          : undefined,
      },
      { onSuccess: () => router.replace("/(tabs)/transactions") },
    );
  const errorMessage = createTransaction.isError
    ? t("newTransaction.saveFailed")
    : null;

  return (
    <PaymentForm
      kind="transaction"
      mode="create"
      isPending={createTransaction.isPending}
      errorMessage={errorMessage}
      onSubmit={handleSubmit}
    />
  );
}
