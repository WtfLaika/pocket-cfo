import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { LogoMark } from "@/components/logo-mark";
import { PrimaryButton } from "@/components/primary-button";
import { onboardingCurrencies, onboardingSteps } from "@/constants/screens";
import { edges } from "@/constants/theme";
import { updateProfile } from "@/features/auth/auth-api";
import { useAuthStore } from "@/features/auth/auth-store";
import { useCreateAccount } from "@/features/finance/queries";
import { setLockEnabled } from "@/features/security/authenticate";
import { useSecurityStore } from "@/features/security/security-store";
import type { CurrencyCode } from "@/features/finance/types";
import { useAppColors } from "@/hooks/use-app-colors";
import { translateAccountType, translateCurrency } from "@/i18n/labels";

export default function OnboardingScreen() {
  const { t } = useTranslation();
  const colors = useAppColors();
  const { height, width } = useWindowDimensions();
  const compact = height < 720;
  const narrow = width < 380;
  const [step, setStep] = useState(0);
  const [securityEnabled, setSecurityEnabled] = useState(true);
  const [currency, setCurrency] = useState<CurrencyCode>("USD");
  const [accountName, setAccountName] = useState("");

  const setUser = useAuthStore((state) => state.setUser);
  const setLock = useSecurityStore((state) => state.setEnabled);
  const createAccount = useCreateAccount();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const finish = async () => {
    setSaving(true);
    setError(null);
    try {
      // Currency first: the account and every later amount use it.
      await updateProfile({ currency });
      if (accountName.trim()) {
        await createAccount.mutateAsync({
          name: accountName.trim(),
          bank: "Pocket CFO",
          type: "CHECKING",
        });
      }
      const user = await updateProfile({ onboardingCompleted: true });
      // Stays off if the device cannot confirm; Settings shows the real state.
      if (securityEnabled) {
        await setLockEnabled(true, {
          promptMessage: t("lock.prompt"),
          fallbackLabel: t("lock.passcodeFallback"),
        });
      } else {
        setLock(false);
      }
      // The root layout's guards move the user to the app once this lands.
      setUser(user);
      router.replace("/");
    } catch {
      setError(t("onboarding.saveFailed"));
      setSaving(false);
    }
  };

  const handleNext = () => {
    if (step < 3) {
      setStep((current) => current + 1);
      return;
    }
    void finish();
  };
  const handleSecurityToggle = () => setSecurityEnabled((value) => !value);
  const getCurrencyPressHandler = (code: CurrencyCode) => () =>
    setCurrency(code);

  const handleBack = () => setStep((current) => Math.max(0, current - 1));
  const securityIcon = securityEnabled ? "🔓" : "🔐";
  const securityStatusText = securityEnabled
    ? t("onboarding.enabled")
    : t("onboarding.disabled");
  const primaryButtonTitle =
    step === 3
      ? t("onboarding.openDashboard")
      : step === 0
        ? t("onboarding.getStarted")
        : t("onboarding.continue");

  return (
    <SafeAreaView edges={edges} className="flex-1 bg-bg">
      <KeyboardAvoidingView
        className={`flex-1 ${compact ? "py-4" : "py-8"} ${compact || narrow ? "px-5" : "px-7"}`}
        behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <View className="flex-row items-center justify-between">
          <Text className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-dark-tertiary">
            Pocket CFO
          </Text>
          <Text className="font-mono text-xs text-dark-tertiary">
            {t("onboarding.stepOf", { step: step + 1, total: 4 })}
          </Text>
        </View>

        <View className="flex-1 justify-center py-4">
          {step === 0 ? (
            <View
              className="items-center"
              style={{ transform: [{ translateY: height * 0.25 }] }}>
              <LogoMark compact={compact} />
              <Text
                className={`text-center font-mono font-bold tracking-tight text-dark-primary ${compact || narrow ? "mt-4 text-3xl" : "mt-7 text-4xl"}`}>
                Pocket CFO
              </Text>
              <Text
                className={`max-w-[280px] text-center leading-6 text-dark-tertiary ${compact ? "mt-2 text-sm" : "mt-3 text-base"}`}>
                {t("onboarding.tagline")}
              </Text>
              <FlashList
                horizontal
                data={onboardingSteps}
                keyExtractor={(item) => String(item)}
                renderItem={({ item }) => (
                  <View
                    className={`h-1 rounded-full ${item === step ? "w-7 bg-accent-500" : "w-2 bg-navy-700"}`}
                  />
                )}
                className={`h-1 ${compact ? "mt-5" : "mt-8"}`}
                contentContainerClassName="gap-2"
                showsHorizontalScrollIndicator={false}
                scrollEnabled={false}
              />
            </View>
          ) : null}

          {step === 1 ? (
            <View>
              <Text className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-dark-tertiary">
                {t("onboarding.stepOf", { step: 2, total: 4 })}
              </Text>
              <Text
                className={`mt-3 font-semibold text-dark-primary ${compact || narrow ? "text-2xl" : "text-3xl"}`}>
                {t("onboarding.secureAccess")}
              </Text>
              <Text className="mt-3 text-base leading-6 text-dark-tertiary">
                {t("onboarding.biometricDescription")}
              </Text>
              <View
                className={`items-center rounded-3xl border border-dark-border bg-dark-surface ${compact ? "mt-5 px-5 py-5" : "mt-10 px-6 py-10"}`}>
                <View
                  className={`items-center justify-center rounded-full border ${compact ? "h-16 w-16" : "h-24 w-24"} ${securityEnabled ? "border-accent-500 bg-accent-500/10" : "border-dark-border bg-navy-800"}`}>
                  <Text className={compact ? "text-3xl" : "text-4xl"}>
                    {securityIcon}
                  </Text>
                </View>
                <Text
                  className={`text-center text-lg font-semibold text-dark-primary ${compact ? "mt-3" : "mt-6"}`}>
                  {t("onboarding.biometricUnlock")}
                </Text>
                <Text
                  className={`mt-2 text-center text-sm leading-5 text-dark-tertiary ${narrow ? "px-1" : ""}`}>
                  {t("onboarding.changeSecurityLater")}
                </Text>
                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: securityEnabled }}
                  onPress={handleSecurityToggle}
                  className={`flex-row items-center rounded-xl px-4 ${compact ? "mt-4 min-h-10" : "mt-6 min-h-[44px]"} ${securityEnabled ? "bg-accent-500/15" : "bg-navy-800"}`}>
                  <Text
                    className={`font-mono text-xs font-bold uppercase tracking-wide ${securityEnabled ? "text-accent-500" : "text-dark-tertiary"}`}>
                    {securityStatusText}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {step === 2 ? (
            <View>
              <Text className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-dark-tertiary">
                {t("onboarding.stepOf", { step: 3, total: 4 })}
              </Text>
              <Text
                className={`mt-3 font-semibold text-dark-primary ${compact || narrow ? "text-2xl" : "text-3xl"}`}>
                {t("onboarding.chooseCurrency")}
              </Text>
              <Text className="mt-3 text-base leading-6 text-dark-tertiary">
                {t("onboarding.currencyDescription")}
              </Text>
              <View
                className={`${compact ? "mt-4 h-[220px]" : "mt-8 h-[328px]"}`}>
                <FlashList
                  data={onboardingCurrencies}
                  keyExtractor={(item) => item.code}
                  renderItem={({ item }) => {
                    const selected = item.code === currency;
                    return (
                      <Pressable
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        onPress={getCurrencyPressHandler(item.code)}
                        className={`flex-row items-center rounded-2xl border ${compact ? "gap-3 p-3" : "gap-4 p-4"} ${selected ? "border-accent-500 bg-accent-500/10" : "border-dark-border bg-dark-surface"}`}>
                        <View
                          className={`items-center justify-center rounded-xl bg-navy-800 ${compact ? "h-9 w-9" : "h-11 w-11"}`}>
                          <Text className="font-mono text-lg font-bold text-dark-primary">
                            {item.symbol}
                          </Text>
                        </View>
                        <View className="flex-1">
                          <Text className="text-sm font-semibold text-dark-primary">
                            {translateCurrency(t, item.code)}
                          </Text>
                          <Text className="mt-1 font-mono text-xs text-dark-tertiary">
                            {item.code}
                          </Text>
                        </View>
                        <View
                          className={`h-5 w-5 rounded-full border-2 ${selected ? "border-accent-500 bg-accent-500" : "border-dark-border"}`}
                        />
                      </Pressable>
                    );
                  }}
                  ItemSeparatorComponent={() => (
                    <View className={compact ? "h-2" : "h-3"} />
                  )}
                  className="flex-1"
                  contentContainerClassName="gap-0"
                  scrollEnabled={false}
                />
              </View>
            </View>
          ) : null}

          {step === 3 ? (
            <View className="flex-1 py-2">
              <Text
                className={`mt-3 font-semibold text-dark-primary ${compact || narrow ? "text-2xl" : "text-3xl"}`}>
                {t("onboarding.addAccount")}
              </Text>
              <Text className="mt-3 text-base leading-6 text-dark-tertiary">
                {t("onboarding.accountDescription")}
              </Text>
              <View className="mt-4 gap-2">
                <Text className="font-mono text-[11px] font-bold uppercase tracking-[1.2px] text-dark-tertiary">
                  {t("onboarding.accountName")}
                </Text>
                <TextInput
                  value={accountName}
                  onChangeText={setAccountName}
                  placeholder={t("onboarding.accountNamePlaceholder")}
                  placeholderTextColor={colors.placeholder}
                  className="rounded-2xl border border-dark-border bg-dark-surface px-4 py-3 text-[16px] text-dark-primary"
                />
              </View>
              <View className={`mt-4 flex-row ${narrow ? "gap-2" : "gap-3"}`}>
                <View
                  className={`flex-1 rounded-2xl border border-accent-500/40 bg-accent-500/10 ${compact || narrow ? "p-3" : "p-4"}`}>
                  <Text className="font-mono text-[11px] font-bold uppercase tracking-[1.1px] text-accent-500">
                    {t("onboarding.type")}
                  </Text>
                  <Text className="mt-2 text-sm font-semibold text-dark-primary">
                    {translateAccountType(t, "Checking")}
                  </Text>
                </View>
                <View
                  className={`flex-1 rounded-2xl border border-dark-border bg-dark-surface ${compact || narrow ? "p-3" : "p-4"}`}>
                  <Text className="font-mono text-[11px] font-bold uppercase tracking-[1.1px] text-dark-tertiary">
                    {t("onboarding.currency")}
                  </Text>
                  <Text className="mt-2 text-sm font-semibold text-dark-primary">
                    {currency}
                  </Text>
                </View>
              </View>
            </View>
          ) : null}
        </View>

        <View className={`shrink-0 gap-3 ${compact ? "mt-3" : "mt-10"}`}>
          {error ? (
            <Text
              accessibilityRole="alert"
              className="text-center text-sm text-danger-500">
              {error}
            </Text>
          ) : null}
          <PrimaryButton
            title={primaryButtonTitle}
            onPress={handleNext}
            disabled={saving}
          />
          {step > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={handleBack}
              className="min-h-[44px] items-center justify-center rounded-xl pressed:bg-navy-800">
              <Text className="text-sm text-dark-tertiary">
                {t("onboarding.back")}
              </Text>
            </Pressable>
          ) : (
            <Text className="text-center text-xs leading-5 text-dark-tertiary">
              {t("onboarding.localDemoData")}
            </Text>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
