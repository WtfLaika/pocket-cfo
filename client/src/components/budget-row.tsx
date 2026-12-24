import { memo, useCallback, useMemo } from "react";
import { Pressable, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import { ProgressBar } from "@/components/progress-bar";
import { formatNumber } from "@/features/finance/format";
import type { Budget } from "@/features/finance/types";
import { translateCategory } from "@/i18n/labels";
import { useMoneyFormatter } from "@/features/finance/use-money-formatter";

interface BudgetRowProps {
  budget: Budget;
  /** Makes the row tappable. Pass a stable function so the memo holds. */
  onPress?: (budget: Budget) => void;
}

export const BudgetRow = memo(function BudgetRow({
  budget,
  onPress,
}: BudgetRowProps) {
  const { t, i18n } = useTranslation();
  const { formatMoney } = useMoneyFormatter();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const progress = useMemo(
    () => (budget.limit > 0 ? budget.spent / budget.limit : 0),
    [budget.spent, budget.limit],
  );
  const handlePress = useCallback(() => onPress?.(budget), [onPress, budget]);
  const card = (
    <View className="rounded-2xl border border-dark-border bg-dark-surface p-4">
      <View className="mb-3 flex-row items-center justify-between">
        <View className="flex-row items-center gap-3">
          <View className="h-9 w-9 items-center justify-center rounded-xl bg-navy-800">
            <Text className="font-mono text-[10px] font-bold text-dark-secondary">
              {translateCategory(t, budget.category).slice(0, 2).toUpperCase()}
            </Text>
          </View>
          <View>
            <Text className="text-sm font-semibold text-dark-primary">
              {translateCategory(t, budget.category)}
            </Text>
            <Text className="mt-1 text-xs text-dark-tertiary">
              {t("budgets.amountOf", {
                spent: formatMoney(budget.spent),
                limit: formatMoney(budget.limit),
              })}
            </Text>
          </View>
        </View>
        <Text
          className={`font-mono text-xs font-bold ${progress >= 0.9 ? "text-danger-500" : "text-dark-tertiary"}`}>
          {formatNumber(Math.round(progress * 100), locale)}%
        </Text>
      </View>
      <ProgressBar
        value={progress}
        color={progress >= 0.9 ? "bg-danger-500" : "bg-accent-500"}
      />
    </View>
  );
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      onPress={handlePress}
      className="pressed:opacity-80">
      {card}
    </Pressable>
  ) : (
    card
  );
});
