import { Pressable, Text } from "react-native";
import { useTranslation } from "react-i18next";

type Props = {
  disabled: boolean;
  onPress: () => void;
  /** Replaces "Continue with Google" where the button confirms something else. */
  label?: string;
};

/** The "Continue with Google" button; each platform supplies its own sign-in. */
export function GoogleButton({ disabled, onPress, label }: Props) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      className="min-h-[52px] items-center justify-center rounded-2xl border border-dark-border bg-dark-surface px-4 pressed:bg-navy-800">
      <Text className="font-mono text-xs font-bold tracking-wide text-dark-primary">
        {label ?? t("auth.continueWithGoogle")}
      </Text>
    </Pressable>
  );
}
