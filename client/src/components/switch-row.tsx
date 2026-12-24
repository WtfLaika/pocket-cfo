import { Pressable, Text, View } from "react-native";

interface SwitchRowProps {
  label: string;
  hint?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}

/** A labelled on/off row, styled like the other settings-style cards. */
export function SwitchRow({ label, hint, value, onValueChange }: SwitchRowProps) {
  const handlePress = () => onValueChange(!value);
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={handlePress}
      className="flex-row items-center rounded-2xl border border-dark-border bg-dark-surface px-4 py-4 pressed:bg-navy-800">
      <View className="flex-1 pr-3">
        <Text className="text-sm font-semibold text-dark-primary">{label}</Text>
        {hint ? (
          <Text className="mt-1 text-xs text-dark-tertiary">{hint}</Text>
        ) : null}
      </View>
      <View
        className={`h-7 w-12 justify-center rounded-full px-1 ${value ? "items-end bg-accent-500" : "items-start bg-navy-700"}`}>
        <View className="h-5 w-5 rounded-full bg-theme-surface" />
      </View>
    </Pressable>
  );
}
