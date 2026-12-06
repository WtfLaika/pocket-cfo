import { Pressable, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import { financeIconColors } from "@/constants/components";
import { formatShortDate } from "@/features/finance/format";
import { useMoneyFormatter } from "@/features/finance/use-money-formatter";
import type { Transaction } from "@/features/finance/types";
import { translateCategory } from "@/i18n/labels";

interface TransactionRowProps {
  transaction: Transaction;
  onPress?: () => void;
}

export function TransactionRow({
  transaction,
  onPress,
}: TransactionRowProps) {
  const { t, i18n } = useTranslation();
  const { formatSignedMoney } = useMoneyFormatter();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const content = (
    <View className="flex-row items-center gap-3">
      <View
        className={`h-10 w-10 items-center justify-center rounded-xl ${financeIconColors[transaction.category] ?? "bg-navy-800"}`}>
        <Text className="font-mono text-xs font-bold text-dark-primary">
          {translateCategory(t, transaction.category).slice(0, 2).toUpperCase()}
        </Text>
      </View>
      <View className="flex-1">
        <Text className="text-sm font-semibold text-dark-primary">
          {transaction.merchant}
        </Text>
        <Text className="mt-1 text-xs text-dark-tertiary">
          {translateCategory(t, transaction.category)} · {formatShortDate(transaction.occurredAt, locale)}
        </Text>
      </View>
      <Text
        className={`font-mono text-sm font-bold ${transaction.amount > 0 ? "text-accent-500" : "text-dark-primary"}`}>
        {formatSignedMoney(transaction.amount)}
      </Text>
    </View>
  );

  return onPress ? (
    <Pressable
      onPress={onPress}
      className="rounded-xl px-1 py-3 pressed:bg-navy-800">
      {content}
    </Pressable>
  ) : (
    <View className="px-1 py-3">{content}</View>
  );
}
