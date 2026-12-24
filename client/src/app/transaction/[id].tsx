import { router, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { DetailRow } from "@/components/detail-row";
import { edges } from "@/constants/theme";
import { formatShortDate, formatTime } from "@/features/finance/format";
import {
  useAccounts,
  useDeleteTransaction,
  useTransaction,
} from "@/features/finance/queries";
import { useMoneyFormatter } from "@/features/finance/use-money-formatter";
import { translateCategory } from "@/i18n/labels";

export default function TransactionDetailScreen() {
  const { t, i18n } = useTranslation();
  const { formatSignedMoney } = useMoneyFormatter();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: transaction, isPending } = useTransaction(id);
  const account = useAccounts().data?.find(
    (item) => item.id === transaction?.accountId,
  );
  const deleteTransaction = useDeleteTransaction();
  const handleBack = () => router.back();
  const handleEdit = () =>
    router.push({ pathname: "/transaction/edit", params: { id } });
  const handleDelete = () =>
    Alert.alert(t("transaction.deleteTitle"), t("transaction.deleteBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.delete"),
        style: "destructive",
        onPress: () =>
          deleteTransaction.mutate(id, {
            onSuccess: handleBack,
            onError: () => Alert.alert(t("transaction.deleteFailed")),
          }),
      },
    ]);

  if (isPending) {
    return <SafeAreaView className="flex-1 bg-bg" />;
  }

  if (!transaction) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-bg">
        <Text className="text-sm text-dark-tertiary">
          {t("transaction.notFound")}
        </Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={edges} className="flex-1 bg-bg">
      <View className="flex-1 gap-6 px-5 pb-8">
        <View className="flex-row items-center justify-between pt-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("common.back")}
            onPress={handleBack}
            className="h-10 w-10 items-center justify-center rounded-xl border border-dark-border bg-dark-surface">
            <Text className="text-xl text-dark-primary">‹</Text>
          </Pressable>
          <Text className="font-mono text-xs font-bold uppercase tracking-[1.5px] text-dark-tertiary">
            {t("transaction.title")}
          </Text>
          <View className="w-10" />
        </View>
        <View className="items-center rounded-3xl border border-dark-border bg-dark-surface px-5 py-8">
          <View className="h-16 w-16 items-center justify-center rounded-2xl bg-accent-500/15">
            <Text className="font-mono text-sm font-bold text-accent-500">
              {translateCategory(t, transaction.category).slice(0, 2).toUpperCase()}
            </Text>
          </View>
          <Text className="mt-5 text-2xl font-semibold text-dark-primary">
            {transaction.merchant}
          </Text>
          <Text
            className={`mt-3 font-mono text-3xl font-bold ${transaction.amount > 0 ? "text-accent-500" : "text-dark-primary"}`}>
            {formatSignedMoney(transaction.amount)}
          </Text>
          <Text className="mt-2 text-sm text-dark-tertiary">
            {t("transaction.at", {
              date: formatShortDate(transaction.occurredAt, locale),
              time: formatTime(transaction.occurredAt, locale),
            })}
          </Text>
        </View>
        <View className="overflow-hidden rounded-2xl border border-dark-border bg-dark-surface">
          <DetailRow
            label={t("transaction.category")}
            value={translateCategory(t, transaction.category)}
          />
          <DetailRow
            label={t("transaction.account")}
            value={account?.name ?? t("common.unknownAccount")}
          />
          <DetailRow
            label={t("transaction.status")}
            value={t("transaction.completed")}
          />
          <DetailRow
            label={t("transaction.note")}
            value={
              transaction.note || t("transaction.noNote")
            }
          />
        </View>
        <View className="flex-row gap-3">
          <Pressable
            accessibilityRole="button"
            onPress={handleEdit}
            className="flex-1 items-center justify-center rounded-2xl border border-dark-border bg-dark-surface py-4 pressed:bg-navy-800">
            <Text className="font-mono text-xs font-bold text-dark-primary">
              {t("common.edit")}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={deleteTransaction.isPending}
            onPress={handleDelete}
            className="flex-1 items-center justify-center rounded-2xl bg-danger-500/15 py-4 pressed:opacity-70 disabled:opacity-50">
            <Text className="font-mono text-xs font-bold text-danger-500">
              {t("common.delete")}
            </Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}
