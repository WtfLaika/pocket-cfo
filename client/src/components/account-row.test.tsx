import { render, screen } from "@testing-library/react-native";

import type { Account } from "@/features/finance/types";

import { AccountRow } from "./account-row";

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en", resolvedLanguage: "en" },
  }),
}));
jest.mock("@/features/auth/auth-store", () => ({
  selectCurrency: () => "USD",
  useAuthStore: (select: () => string) => select(),
}));

const account: Account = {
  id: "a",
  name: "Savings",
  bank: "Mizuho",
  type: "Savings",
  balance: 1500,
  currency: "JPY",
  syncStatus: "SYNCED",
  lastSyncedAt: null,
  color: "info",
};

describe("AccountRow", () => {
  it("shows the balance in the account's currency, not the profile's", async () => {
    await render(<AccountRow account={account} />);
    expect(screen.getByText("¥1,500")).toBeOnTheScreen();
  });
});
