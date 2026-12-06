import * as SecureStore from "expo-secure-store";
import { create } from "zustand";

import { accounts, budgets, transactions } from "./data";
import type { Budget, CurrencyCode, Transaction } from "./types";

type FinanceState = {
  hydrated: boolean;
  onboardingComplete: boolean;
  securityEnabled: boolean;
  currency: CurrencyCode;
  accounts: typeof accounts;
  transactions: Transaction[];
  budgets: Budget[];
  hydrate: () => Promise<void>;
  completeOnboarding: (currency: CurrencyCode) => Promise<void>;
  resetOnboarding: () => Promise<void>;
  toggleSecurity: (enabled: boolean) => void;
  addTransaction: (transaction: Transaction) => void;
};

const ONBOARDING_KEY = "pocket-cfo:onboarding-complete";
const CURRENCY_KEY = "pocket-cfo:currency";

function isCurrencyCode(value: string | null): value is CurrencyCode {
  return value === "USD" || value === "EUR" || value === "GBP" || value === "JPY";
}

export const useFinanceStore = create<FinanceState>((set) => ({
  hydrated: false,
  onboardingComplete: false,
  securityEnabled: false,
  currency: "USD",
  accounts,
  transactions,
  budgets,
  hydrate: async () => {
    try {
      const [onboardingComplete, currency] = await Promise.all([
        SecureStore.getItemAsync(ONBOARDING_KEY),
        SecureStore.getItemAsync(CURRENCY_KEY),
      ]);
      set({
        hydrated: true,
        onboardingComplete: onboardingComplete === "true",
        currency: isCurrencyCode(currency) ? currency : "USD",
      });
    } catch {
      set({ hydrated: true });
    }
  },
  completeOnboarding: async (currency) => {
    set({ onboardingComplete: true, currency });
    try {
      await Promise.all([
        SecureStore.setItemAsync(ONBOARDING_KEY, "true"),
        SecureStore.setItemAsync(CURRENCY_KEY, currency),
      ]);
    } catch {}
  },
  resetOnboarding: async () => {
    set({ onboardingComplete: false, currency: "USD" });
    try {
      await Promise.all([
        SecureStore.deleteItemAsync(ONBOARDING_KEY),
        SecureStore.deleteItemAsync(CURRENCY_KEY),
      ]);
    } catch {}
  },
  toggleSecurity: (securityEnabled) => set({ securityEnabled }),
  addTransaction: (transaction) =>
    set((state) => ({ transactions: [transaction, ...state.transactions] })),
}));
