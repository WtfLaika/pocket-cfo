import { DateTimePicker } from "@expo/ui/community/datetime-picker";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { formatLongDate } from "@/features/finance/format";
import { useAppColors } from "@/hooks/use-app-colors";

interface DateFieldProps {
  label: string;
  value: Date;
  onChange: (date: Date) => void;
  /** Earliest selectable day. */
  minimumDate?: Date;
}

/**
 * A row that shows a date and opens the native picker when pressed: a dialog
 * on Android, an inline calendar below the row on iOS.
 */
export function DateField({ label, value, onChange, minimumDate }: DateFieldProps) {
  const { i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const colors = useAppColors();
  const [open, setOpen] = useState(false);

  const handleToggle = () => setOpen((current) => !current);
  const handleDismiss = () => setOpen(false);
  const handleChange = (_: unknown, date: Date) => {
    onChange(date);
    setOpen(false);
  };

  return (
    <View className="gap-2">
      <Text className="font-mono text-[11px] font-bold uppercase tracking-[1.2px] text-dark-tertiary">
        {label}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: formatLongDate(value, locale) }}
        onPress={handleToggle}
        className="min-h-[52px] justify-center rounded-2xl border border-dark-border bg-dark-surface px-4 py-3">
        <Text className="font-mono text-[16px] text-dark-primary">
          {formatLongDate(value, locale)}
        </Text>
      </Pressable>
      {open ? (
        <DateTimePicker
          value={value}
          mode="date"
          display="inline"
          minimumDate={minimumDate}
          accentColor={colors.accent}
          themeVariant="dark"
          onValueChange={handleChange}
          onDismiss={handleDismiss}
        />
      ) : null}
    </View>
  );
}
