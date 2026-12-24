import { router, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { DetailRow } from "@/components/detail-row";
import { LoadState } from "@/components/load-state";
import { PrimaryButton } from "@/components/primary-button";
import { edges } from "@/constants/theme";
import { formatShortDateUtc } from "@/features/finance/format";
import {
  useAccounts,
  useDeleteRecurring,
  useRecurring,
  useSkipRecurring,
} from "@/features/finance/queries";
import { useMoneyFormatter } from "@/features/finance/use-money-formatter";
import { translateCategory } from "@/i18n/labels";

export default function RecurringDetailScreen() {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const { formatMoney } = useMoneyFormatter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, isError, isPaused, refetch } = useRecurring();
  const accounts = useAccounts().data;
  const skipRecurring = useSkipRecurring();
  const deleteRecurring = useDeleteRecurring();
  const payment = data?.find(
    (item) => item.id === id && item.source === "scheduled",
  );
  const handleBack = () => router.back();

  const header = (
    <View className="flex-row items-center justify-between pb-4 pt-3">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("common.back")}
        onPress={handleBack}
        className="h-10 w-10 items-center justify-center rounded-xl border border-dark-border bg-dark-surface">
        <Text className="text-xl text-dark-primary">‹</Text>
      </Pressable>
      <Text
        accessibilityRole="header"
        className="font-mono text-xs font-bold uppercase tracking-[1.5px] text-dark-tertiary">
        {t("recurring.detailTitle")}
      </Text>
      <View className="w-10" />
    </View>
  );

  if (!payment) {
    return (
      <SafeAreaView edges={edges} className="flex-1 bg-bg px-5">
        {header}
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

  const dueDate = formatShortDateUtc(payment.nextDate, locale);
  const accountName =
    accounts?.find((account) => account.id === payment.accountId)?.name ?? "—";

  const handleEdit = () =>
    router.push({ pathname: "/recurring/edit", params: { id: payment.id } });
  const handleSkip = () =>
    Alert.alert(
      t("recurring.skipTitle"),
      t("recurring.skipBody", { date: dueDate }),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("recurring.skipNext"),
          onPress: () =>
            skipRecurring.mutate(payment.id, {
              onError: () => Alert.alert(t("recurring.skipFailed")),
            }),
        },
      ],
    );
  const handleDelete = () =>
    Alert.alert(t("recurring.deleteTitle"), t("recurring.deleteBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.delete"),
        style: "destructive",
        onPress: () =>
          deleteRecurring.mutate(payment.id, {
            onSuccess: handleBack,
            onError: () => Alert.alert(t("recurring.deleteFailed")),
          }),
      },
    ]);

  return (
    <SafeAreaView edges={edges} className="flex-1 bg-bg">
      <ScrollView
        className="flex-1 px-5"
        contentContainerClassName="gap-5 pb-8"
        showsVerticalScrollIndicator={false}>
        {header}
        <View className="rounded-3xl border border-dark-border bg-dark-surface p-5">
          <Text className="text-lg font-semibold text-dark-primary">
            {payment.merchant}
          </Text>
          <Text
            className={`mt-3 font-mono text-3xl font-bold ${payment.direction === "inflow" ? "text-accent-500" : "text-dark-primary"}`}>
            {formatMoney(payment.amount)}
          </Text>
          <Text className="mt-1 text-sm text-dark-tertiary">
            {t("recurring.summary", {
              cadence: t(`recurring.cadence.${payment.cadence}`),
              date: dueDate,
            })}
          </Text>
        </View>
        <View className="rounded-2xl border border-dark-border bg-dark-surface">
          <DetailRow
            label={t("recurring.category")}
            value={translateCategory(t, payment.category)}
          />
          <DetailRow label={t("recurring.account")} value={accountName} />
          <DetailRow
            label={t("recurring.lastPosted")}
            value={
              payment.lastPostedAt
                ? formatShortDateUtc(payment.lastPostedAt, locale)
                : t("recurring.neverPosted")
            }
          />
        </View>
        <View className="gap-3">
          <PrimaryButton title={t("recurring.edit")} onPress={handleEdit} />
          <Pressable
            accessibilityRole="button"
            disabled={skipRecurring.isPending}
            onPress={handleSkip}
            className="min-h-[48px] items-center justify-center rounded-2xl border border-dark-border bg-dark-surface pressed:opacity-70 disabled:opacity-50">
            <Text className="font-mono text-xs font-bold text-dark-primary">
              {t("recurring.skipNext")}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={deleteRecurring.isPending}
            onPress={handleDelete}
            className="min-h-[48px] items-center justify-center rounded-2xl bg-danger-500/15 pressed:opacity-70 disabled:opacity-50">
            <Text className="font-mono text-xs font-bold text-danger-500">
              {t("recurring.delete")}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
