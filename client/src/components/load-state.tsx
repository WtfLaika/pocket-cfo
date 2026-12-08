import { useTranslation } from "react-i18next";
import { ActivityIndicator, Text, View } from "react-native";

import { PrimaryButton } from "@/components/primary-button";
import { useAppColors } from "@/hooks/use-app-colors";

type LoadStateProps = {
  /** The request cannot finish on its own (it failed, or we are offline). */
  failed: boolean;
  onRetry: () => void;
};

/** Stands in for content that has not loaded: progress, or an error with a retry. */
export function LoadState({ failed, onRetry }: LoadStateProps) {
  const { t } = useTranslation();
  const colors = useAppColors();

  if (!failed) {
    return (
      <ActivityIndicator
        accessibilityLabel={t("common.loading")}
        className="py-8"
        color={colors.accent}
      />
    );
  }
  return (
    <View className="gap-4 py-8">
      <Text
        accessibilityRole="alert"
        className="text-center text-sm text-danger-500">
        {t("common.loadFailed")}
      </Text>
      <PrimaryButton title={t("common.retry")} onPress={onRetry} />
    </View>
  );
}
