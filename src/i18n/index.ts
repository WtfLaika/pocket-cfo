import * as SecureStore from "expo-secure-store";
import { getLocales } from "expo-localization";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { Platform } from "react-native";

import { resolveAppLanguage, type AppLanguage } from "./language";
import { resources } from "./resources";

export type { AppLanguage } from "./language";

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "translation";
    resources: (typeof resources)["en"];
  }
}

const LANGUAGE_KEY = "pocket-cfo-language";

i18n.use(initReactI18next);

async function readSavedLanguage() {
  try {
    if (Platform.OS === "web") {
      return globalThis.localStorage?.getItem(LANGUAGE_KEY) ?? null;
    }

    return await SecureStore.getItemAsync(LANGUAGE_KEY);
  } catch {
    return null;
  }
}

async function saveLanguage(language: AppLanguage) {
  try {
    if (Platform.OS === "web") {
      globalThis.localStorage?.setItem(LANGUAGE_KEY, language);
      return;
    }

    await SecureStore.setItemAsync(LANGUAGE_KEY, language);
  } catch {}
}

function getDeviceLanguage(): AppLanguage {
  return getLocales()[0]?.languageCode?.toLowerCase() === "es" ? "es" : "en";
}

async function initializeI18n() {
  const savedLanguage = await readSavedLanguage();
  const language = resolveAppLanguage(
    savedLanguage,
    getLocales()[0]?.languageCode ?? null,
  );

  await i18n.init({
    resources,
    lng: language,
    fallbackLng: "en",
    interpolation: { escapeValue: false },
  });
}

export const i18nReady = initializeI18n();

export async function setAppLanguage(language: AppLanguage) {
  await saveLanguage(language);
  await i18n.changeLanguage(language);
}

export default i18n;