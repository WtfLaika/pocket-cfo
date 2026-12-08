import { exportTypes } from "@/constants/exports";
import { edges } from "@/constants/theme";
import { exportAndShare } from "@/features/finance/export-file";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function ExportScreen() {
  const { t } = useTranslation();
  const [format, setFormat] = useState<(typeof exportTypes)[number]>("CSV");
  const [status, setStatus] = useState<"idle" | "working" | "done" | "failed">(
    "idle",
  );
  const goBack = () => router.back();
  const getFormatPressHandler =
    (value: (typeof exportTypes)[number]) => () => {
      setFormat(value);
      setStatus("idle");
    };
  const handleExport = async () => {
    setStatus("working");
    try {
      const shared = await exportAndShare(format, t("export.shareDialogTitle"));
      setStatus(shared ? "done" : "failed");
    } catch {
      setStatus("failed");
    }
  };

  const formatLabel = t(format === "CSV" ? "export.csv" : "export.printable");
  const exportButtonText =
    status === "working"
      ? t("export.preparing")
      : t(status === "done" ? "export.ready" : "export.createExport", {
          format: formatLabel,
        });

  return (
    <SafeAreaView edges={edges} className="flex-1 bg-bg">
      <View className="flex-1 gap-6 px-5 pb-8">
        <View className="gap-6">
          <View className="flex-row items-center gap-3 pt-3">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("common.back")}
              onPress={goBack}
              className="h-10 w-10 items-center justify-center rounded-xl border border-dark-border bg-dark-surface">
              <Text className="text-xl text-dark-primary">‹</Text>
            </Pressable>
            <Text className="text-2xl font-semibold text-dark-primary">
              {t("export.title")}
            </Text>
          </View>
          <Text className="text-sm leading-5 text-dark-tertiary">
            {t("export.description")}
          </Text>
          <Text className="font-mono text-[11px] font-bold uppercase tracking-[1.2px] text-dark-tertiary">
            {t("export.format")}
          </Text>
        </View>
        <View className="flex-row gap-3">
          {exportTypes.map((item) => (
            <Pressable
              key={item}
              onPress={getFormatPressHandler(item)}
              className={`flex-1 items-center rounded-2xl border py-4 ${format === item ? "border-accent-500 bg-accent-500/10" : "border-dark-border bg-dark-surface"}`}>
              <Text
                className={`font-mono text-xs font-bold ${format === item ? "text-accent-500" : "text-dark-tertiary"}`}>
                {t(item === "CSV" ? "export.csv" : "export.printable")}
              </Text>
            </Pressable>
          ))}
        </View>
        <View className="gap-6 pt-6">
          <View className="rounded-2xl border border-dark-border bg-dark-surface p-4">
            <Text className="font-mono text-[11px] font-bold uppercase tracking-[1.2px] text-dark-tertiary">
              {t("export.includedData")}
            </Text>
            <Text className="mt-3 text-sm leading-6 text-dark-primary">
              {t("export.dataDescription")}
            </Text>
          </View>
          {status === "failed" ? (
            <Text accessibilityRole="alert" className="text-center text-sm text-danger-500">
              {t("export.failed")}
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            disabled={status === "working"}
            onPress={() => void handleExport()}
            className="min-h-[52px] items-center justify-center rounded-2xl bg-accent-500 pressed:opacity-70 disabled:opacity-50">
            <Text className="font-mono text-sm font-bold text-navy-950">
              {exportButtonText}
            </Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}
