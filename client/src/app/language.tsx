import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { edges } from "@/constants/theme";
import { setAppLanguage, type AppLanguage } from "@/i18n";

const languages: AppLanguage[] = ["en", "es"];

export default function LanguageScreen() {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const current: AppLanguage = locale === "es" ? "es" : "en";
  const handleBack = () => router.back();
  const handleSelect = (value: AppLanguage) => {
    void setAppLanguage(value);
    router.back();
  };

  return (
    <SafeAreaView edges={edges} className="flex-1 bg-bg">
      <View className="gap-6 px-5 pb-5 pt-3">
        <View className="flex-row items-center gap-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("common.back")}
            onPress={handleBack}
            className="h-10 w-10 items-center justify-center rounded-xl border border-dark-border bg-dark-surface">
            <Text className="text-xl text-dark-primary">‹</Text>
          </Pressable>
          <Text
            accessibilityRole="header"
            className="text-2xl font-semibold text-dark-primary">
            {t("settings.language")}
          </Text>
        </View>
      </View>
      <View className="mx-5 overflow-hidden rounded-2xl border border-dark-border bg-dark-surface">
        {languages.map((value, index) => (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ selected: current === value }}
            onPress={() => handleSelect(value)}
            className={`flex-row items-center px-4 py-4 pressed:bg-navy-800 ${index > 0 ? "border-t border-dark-border" : ""}`}>
            <Text
              className={`flex-1 text-sm ${current === value ? "font-semibold text-accent-500" : "text-dark-primary"}`}>
              {t(`languages.${value}`)}
            </Text>
            {current === value ? (
              <Text className="text-sm font-bold text-accent-500">✓</Text>
            ) : null}
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}
