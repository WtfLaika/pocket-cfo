import { router } from "expo-router";
import { useTranslation } from "react-i18next";

import { PaymentForm, type PaymentFormValues } from "@/components/payment-form";
import { toDateOnly } from "@/features/finance/format";
import { useCreateRecurring } from "@/features/finance/queries";

export default function NewRecurringScreen() {
  const { t } = useTranslation();
  const createRecurring = useCreateRecurring();

  const handleSubmit = ({ recurring, ...values }: PaymentFormValues) => {
    if (!recurring) return;
    createRecurring.mutate(
      {
        accountId: values.accountId,
        merchant: values.merchant,
        category: values.category,
        amount: values.category === "Income" ? values.amount : -values.amount,
        cadence: recurring.cadence,
        startDate: toDateOnly(recurring.date),
      },
      { onSuccess: () => router.back() },
    );
  };
  const errorMessage = createRecurring.isError ? t("recurring.saveFailed") : null;

  return (
    <PaymentForm
      kind="recurring"
      mode="create"
      isPending={createRecurring.isPending}
      errorMessage={errorMessage}
      onSubmit={handleSubmit}
    />
  );
}
