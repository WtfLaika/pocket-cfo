import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { LogoMark } from "@/components/logo-mark";
import { PrimaryButton } from "@/components/primary-button";
import { edges } from "@/constants/theme";
import { authErrorMessage } from "@/features/auth/auth-errors";
import { useAuthStore } from "@/features/auth/auth-store";
import {
  GoogleSignInButton,
  googleSignInEnabled,
} from "@/features/auth/google";
import { emailFromIdToken } from "@/features/auth/id-token";
import { useAppColors } from "@/hooks/use-app-colors";
import { ApiError } from "@/lib/api";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 12;

// Inputs take a bare size: `text-base` adds a line height, which makes iOS draw
// typed text lower than the placeholder.
const inputClass =
  "rounded-2xl border border-dark-border bg-dark-surface px-4 py-4 text-[16px] text-dark-primary";
const labelClass =
  "font-mono text-[11px] font-bold uppercase tracking-[1.2px] text-dark-tertiary";

export default function SignInScreen() {
  const { t, i18n } = useTranslation();
  const colors = useAppColors();
  const signIn = useAuthStore((state) => state.signIn);
  const register = useAuthStore((state) => state.register);
  const signInWithGoogle = useAuthStore((state) => state.signInWithGoogle);
  const [mode, setMode] = useState<"signIn" | "register">("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const registering = mode === "register";

  const validate = () => {
    if (!EMAIL_PATTERN.test(email.trim())) return t("auth.invalidEmail");
    if (registering && displayName.trim().length === 0)
      return t("auth.nameRequired");
    if (registering && password.length < MIN_PASSWORD_LENGTH)
      return t("auth.passwordTooShort");
    if (password.length === 0) return t("auth.invalidCredentials");
    return null;
  };

  const run = async (action: () => Promise<void>) => {
    setSubmitting(true);
    setError(null);
    try {
      await action();
      // The root layout swaps to the signed-in routes once the store updates.
    } catch (cause) {
      setError(authErrorMessage(t, cause));
      setSubmitting(false);
    }
  };

  const handleSubmit = () => {
    const problem = validate();
    if (problem) return setError(problem);
    const normalizedEmail = email.trim().toLowerCase();
    void run(() =>
      registering
        ? register({
            email: normalizedEmail,
            password,
            displayName: displayName.trim(),
            locale: i18n.resolvedLanguage === "es" ? "es" : "en",
          })
        : signIn(normalizedEmail, password),
    );
  };

  // Signing in never creates an account. If Google has none for this person, move
  // them to the sign-up form with their Google address filled in, where the same
  // button creates one.
  const handleGoogleToken = (idToken: string) =>
    void run(async () => {
      try {
        await signInWithGoogle(idToken, registering);
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 404) {
          setMode("register");
          const googleEmail = emailFromIdToken(idToken);
          if (googleEmail) setEmail(googleEmail);
        }
        throw cause;
      }
    });

  const toggleMode = () => {
    setError(null);
    setMode(registering ? "signIn" : "register");
  };

  return (
    <SafeAreaView edges={edges} className="flex-1 bg-bg">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="flex-grow justify-center gap-6 px-7 py-8">
          <View className="items-center gap-3">
            <LogoMark />
            <Text className="font-mono text-lg font-bold text-dark-primary">
              Pocket CFO
            </Text>
            <Text className="text-center text-sm text-dark-tertiary">
              {t("auth.tagline")}
            </Text>
          </View>

          <Text className="text-2xl font-semibold text-dark-primary">
            {registering ? t("auth.registerTitle") : t("auth.signInTitle")}
          </Text>

          <View className="gap-4">
            {registering ? (
              <View className="gap-2">
                <Text className={labelClass}>{t("auth.displayName")}</Text>
                <TextInput
                  value={displayName}
                  onChangeText={setDisplayName}
                  autoComplete="name"
                  textContentType="name"
                  placeholderTextColor={colors.placeholder}
                  className={inputClass}
                />
              </View>
            ) : null}
            <View className="gap-2">
              <Text className={labelClass}>{t("auth.email")}</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="username"
                placeholderTextColor={colors.placeholder}
                className={inputClass}
              />
            </View>
            <View className="gap-2">
              <Text className={labelClass}>{t("auth.password")}</Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoComplete={registering ? "new-password" : "current-password"}
                textContentType={registering ? "newPassword" : "password"}
                placeholderTextColor={colors.placeholder}
                onSubmitEditing={handleSubmit}
                className={inputClass}
              />
              {registering ? (
                <Text className="text-xs text-dark-tertiary">
                  {t("auth.passwordHint")}
                </Text>
              ) : null}
            </View>
          </View>

          {error ? (
            <Text
              accessibilityRole="alert"
              className="rounded-xl bg-danger-500/10 px-4 py-3 text-sm text-danger-500">
              {error}
            </Text>
          ) : null}

          <View className="gap-3">
            <PrimaryButton
              title={
                registering ? t("auth.registerButton") : t("auth.signInButton")
              }
              onPress={handleSubmit}
              disabled={submitting}
            />
            {googleSignInEnabled ? (
              <>
                <Text className="text-center text-xs text-dark-tertiary">
                  {t("auth.or")}
                </Text>
                <GoogleSignInButton
                  onIdToken={handleGoogleToken}
                  onError={() => setError(t("auth.googleFailed"))}
                />
              </>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={toggleMode}
              className="min-h-[44px] items-center justify-center rounded-xl pressed:bg-navy-800">
              <Text className="text-sm text-dark-tertiary">
                {registering
                  ? t("auth.switchToSignIn")
                  : t("auth.switchToRegister")}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
