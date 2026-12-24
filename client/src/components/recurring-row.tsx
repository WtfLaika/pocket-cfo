import { memo, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { daysUntilUtc, formatShortDateUtc } from "@/features/finance/format";
import type { RecurringPayment } from "@/features/finance/types";
import { useMoneyFormatter } from "@/features/finance/use-money-formatter";

interface RecurringRowProps {
  payment: RecurringPayment;
  /** Makes the row tappable. Pass a stable function so the memo holds. */
  onPress?: (payment: RecurringPayment) => void;
}

/** How soon a payment is due, for the chip: only the coming week is worth a label. */
function useDueLabel(nextDate: string) {
  const { t } = useTranslation();
  const days = daysUntilUtc(nextDate);
  if (days > 7) return null;
  return days <= 0 ? t("recurring.dueToday") : t("recurring.dueIn", { count: days });
}

export const RecurringRow = memo(function RecurringRow({
  payment,
  onPress,
}: RecurringRowProps) {
  const { t, i18n } = useTranslation();
  const { formatMoney } = useMoneyFormatter();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const dueLabel = useDueLabel(payment.nextDate);
  const handlePress = useCallback(() => onPress?.(payment), [onPress, payment]);

  const card = (
    <View className="rounded-2xl border border-dark-border bg-dark-surface p-4">
      <View className="flex-row items-center gap-3">
        <View className="flex-1">
          <Text className="text-sm font-semibold text-dark-primary">
            {payment.merchant}
          </Text>
          <Text className="mt-1 text-xs text-dark-tertiary">
            {t(`recurring.cadence.${payment.cadence}`)} ·{" "}
            {t("recurring.next", {
              date: formatShortDateUtc(payment.nextDate, locale),
            })}
          </Text>
        </View>
        <View className="items-end gap-1">
          <Text
            className={`font-mono text-sm font-bold ${payment.direction === "inflow" ? "text-accent-500" : "text-dark-primary"}`}>
            {formatMoney(payment.amount)}
          </Text>
          {dueLabel ? (
            <Text className="font-mono text-[10px] font-bold uppercase text-warning-500">
              {dueLabel}
            </Text>
          ) : null}
        </View>
      </View>
      {payment.priceChange ? (
        <View className="mt-4 rounded-xl bg-warning-500/10 px-3 py-2">
          <Text className="font-mono text-[11px] font-bold text-warning-500">
            {t("recurring.priceUp", { amount: formatMoney(payment.priceChange) })}
          </Text>
        </View>
      ) : null}
    </View>
  );

  if (!onPress) return card;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={payment.merchant}
      onPress={handlePress}
      className="active:opacity-80">
      {card}
    </Pressable>
  );
});
