import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AccountRow } from "@/components/account-row";
import { edges } from "@/constants/theme";
import { useAccounts, useRefresh } from "@/features/finance/queries";

export default function AccountsScreen() {
  const { t } = useTranslation();
  const accounts = useAccounts().data ?? [];
  const { refreshing, onRefresh } = useRefresh();

  const goBack = () => router.back();
  return (
    <SafeAreaView edges={edges} className="flex-1 bg-bg">
      <View className="gap-6 px-5 pb-5 pt-3">
        <View className="flex-row items-center gap-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("common.back")}
            onPress={goBack}
            className="h-10 w-10 items-center justify-center rounded-xl border border-dark-border bg-dark-surface">
            <Text className="text-xl text-dark-primary">‹</Text>
          </Pressable>
          <Text className="text-2xl font-semibold text-dark-primary">
            {t("accounts.title")}
          </Text>
        </View>
        <Text className="text-sm leading-5 text-dark-tertiary">
          {t("accounts.description")}
        </Text>
      </View>
      <FlashList
        data={accounts}
        keyExtractor={(account) => account.id}
        renderItem={({ item }) => <AccountRow account={item} />}
        ItemSeparatorComponent={() => <View className="h-3" />}
        refreshing={refreshing}
        onRefresh={() => void onRefresh()}
        className="flex-1"
        contentContainerClassName="px-5 pb-8"
      />
    </SafeAreaView>
  );
}
