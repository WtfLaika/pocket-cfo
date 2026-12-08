import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ScreenHeader } from "@/components/screen-header";
import { TransactionRow } from "@/components/transaction-row";
import { transactionCategories } from "@/constants/screens";
import { topEdges } from "@/constants/theme";
import { toApiCategory } from "@/features/finance/mappers";
import { useRefresh, useTransactions } from "@/features/finance/queries";
import type { TransactionCategory } from "@/features/finance/types";
import { translateCategory } from "@/i18n/labels";
import { useAppColors } from "@/hooks/use-app-colors";

export default function TransactionsScreen() {
  const { t } = useTranslation();
  const colors = useAppColors();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [category, setCategory] = useState<TransactionCategory | "All">("All");
  const { refreshing, onRefresh } = useRefresh();

  // Filtering happens on the server (cursor pagination), so debounce keystrokes.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const { data, isPending, isError, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } =
    useTransactions({
      search: debouncedSearch || undefined,
      category: category === "All" ? undefined : toApiCategory(category),
    });
  const transactions = data ?? [];
  const handleAddTransaction = () => router.push("/transaction/new");
  const getCategoryPressHandler = (value: TransactionCategory | "All") => () =>
    setCategory(value);
  const getTransactionPressHandler = (id: string) => () =>
    router.push(`/transaction/${id}`);

  return (
    <SafeAreaView edges={topEdges} className="flex-1 bg-bg">
      <View className="gap-5 px-5 pb-5 pt-3">
        <ScreenHeader
          eyebrow={t("transactions.eyebrow")}
          title={t("transactions.title")}
          action={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("transactions.addAccessibility")}
              onPress={handleAddTransaction}
              className="h-10 w-10 items-center justify-center rounded-xl bg-accent-500 pressed:opacity-70">
              <Text className="text-xl font-bold text-navy-950">+</Text>
            </Pressable>
          }
        />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={t("transactions.searchPlaceholder")}
          placeholderTextColor={colors.placeholder}
          className="rounded-2xl border border-dark-border bg-dark-surface px-4 py-4 text-[14px] text-dark-primary"
        />
        <FlashList
          horizontal
          data={transactionCategories}
          keyExtractor={(item) => item}
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-2"
          renderItem={({ item }) => (
            <Pressable
              onPress={getCategoryPressHandler(item)}
              className={`rounded-full border px-4 py-2.5 ${category === item ? "border-accent-500 bg-accent-500/15" : "border-dark-border bg-dark-surface"}`}>
              <Text
                className={`font-mono text-[11px] font-bold ${category === item ? "text-accent-500" : "text-dark-tertiary"}`}>
                {translateCategory(t, item)}
              </Text>
            </Pressable>
          )}
        />
      </View>
      <FlashList
        // A new filter is a new list. Without this, FlashList stays anchored to
        // a previously visible row and opens the results part-way down.
        key={`${category}:${debouncedSearch}`}
        data={transactions}
        keyExtractor={(transaction) => transaction.id}
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        refreshing={refreshing}
        onRefresh={() => void onRefresh()}
        renderItem={({ item }) => (
          <TransactionRow
            transaction={item}
            onPress={getTransactionPressHandler(item.id)}
          />
        )}
        ItemSeparatorComponent={() => <View className="h-1" />}
        ListEmptyComponent={
          isPending ? (
            <ActivityIndicator className="py-8" color={colors.accent} />
          ) : isError ? (
            <Pressable onPress={() => void refetch()} className="py-8">
              <Text className="text-center text-sm text-danger-500">
                {t("common.loadFailed")}
              </Text>
            </Pressable>
          ) : (
            <Text className="px-2 py-8 text-center text-sm text-dark-tertiary">
              {t("transactions.empty")}
            </Text>
          )
        }
        ListFooterComponent={
          isFetchingNextPage ? (
            <ActivityIndicator className="py-4" color={colors.accent} />
          ) : null
        }
        className="flex-1"
        contentContainerClassName="px-5 pb-8"
        keyboardShouldPersistTaps="handled"
      />
    </SafeAreaView>
  );
}
