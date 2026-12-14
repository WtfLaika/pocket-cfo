import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { edges } from "@/constants/theme";
import type { DeleteAccountProof } from "@/features/auth/auth-api";
import { deleteAccountErrorMessage } from "@/features/auth/auth-errors";
import { useAuthStore } from "@/features/auth/auth-store";
import { useAppColors } from "@/hooks/use-app-colors";

const goBack = () => router.back();

/**
 * Permanent account deletion. The caller proves who they are again with their
 * password, so a borrowed phone or a stolen token is not enough, and then
 * confirms in a dialog.
 */
export default function DeleteAccountScreen() {
  const { t } = useTranslation();
  const colors = useAppColors();
  const deleteAccount = useAuthStore((state) => state.deleteAccount);
  const [password, setPassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async (proof: DeleteAccountProof) => {
    setDeleting(true);
    setError(null);
    try {
      await deleteAccount(proof);
      // The root layout moves to sign-in once the session is gone.
    } catch (cause) {
      setError(deleteAccountErrorMessage(t, cause));
      setDeleting(false);
    }
  };

  const confirmThenRemove = (proof: DeleteAccountProof) => {
    Alert.alert(t("deleteAccount.alertTitle"), t("deleteAccount.alertBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("deleteAccount.alertAction"),
        style: "destructive",
        onPress: () => void remove(proof),
      },
    ]);
  };

  const handlePasswordSubmit = () => {
    if (password.length === 0) return setError(t("deleteAccount.passwordRequired"));
    setError(null);
    confirmThenRemove({ password });
  };

  return (
    <SafeAreaView edges={edges} className="flex-1 bg-bg">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="gap-6 px-5 pb-8">
          <View className="flex-row items-center gap-3 pt-3">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("common.back")}
              onPress={goBack}
              className="h-10 w-10 items-center justify-center rounded-xl border border-dark-border bg-dark-surface">
              <Text className="text-xl text-dark-primary">‹</Text>
            </Pressable>
            <Text className="text-2xl font-semibold text-dark-primary">
              {t("deleteAccount.title")}
            </Text>
          </View>

          <View className="rounded-2xl border border-danger-500/30 bg-danger-500/10 p-4">
            <Text className="text-sm leading-5 text-dark-primary">
              {t("deleteAccount.warning")}
            </Text>
          </View>

          <Text className="text-sm text-dark-tertiary">
            {t("deleteAccount.confirmHint")}
          </Text>

          <View className="gap-2">
            <Text className="font-mono text-[11px] font-bold uppercase tracking-[1.2px] text-dark-tertiary">
              {t("auth.password")}
            </Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              editable={!deleting}
              placeholderTextColor={colors.placeholder}
              onSubmitEditing={handlePasswordSubmit}
              className="rounded-2xl border border-dark-border bg-dark-surface px-4 py-4 text-[16px] text-dark-primary"
            />
          </View>

          {error ? (
            <Text accessibilityRole="alert" className="text-sm text-danger-500">
              {error}
            </Text>
          ) : null}

          <Pressable
            accessibilityRole="button"
            disabled={deleting}
            onPress={handlePasswordSubmit}
            className="min-h-[52px] items-center justify-center rounded-2xl bg-danger-500 px-4 pressed:opacity-70 disabled:opacity-50">
            <Text className="font-mono text-sm font-bold tracking-wide text-white">
              {deleting ? t("deleteAccount.working") : t("deleteAccount.submit")}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
