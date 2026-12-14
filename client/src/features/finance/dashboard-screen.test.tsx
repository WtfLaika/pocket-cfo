import { fireEvent, render, screen } from "@testing-library/react-native";

import DashboardScreen from "@/app/(tabs)/index";

import { useAccounts, useBudgets, useInsights, useRecentTransactions } from "./queries";

jest.mock("@shopify/flash-list", () => {
  const { createElement } = jest.requireActual("react");
  const { FlatList } = jest.requireActual("react-native");
  return {
    // FlatList gives separators no `trailingItem`, which this screen's one reads.
    FlashList: ({ ItemSeparatorComponent, ...props }: Record<string, unknown>) =>
      createElement(FlatList, props),
  };
});
jest.mock("expo-router", () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
}));
jest.mock("@/components/account-row", () => ({ AccountRow: () => null }));
jest.mock("@/components/budget-row", () => ({ BudgetRow: () => null }));
jest.mock("@/components/transaction-row", () => ({ TransactionRow: () => null }));
jest.mock("@/features/auth/auth-store", () => ({
  useAuthStore: (select: (state: unknown) => unknown) =>
    select({ user: { displayName: "Ada Lovelace" } }),
}));
jest.mock("@/hooks/use-app-colors", () => ({ useAppColors: () => ({ accent: "green" }) }));
jest.mock("./use-money-formatter", () => ({
  useMoneyFormatter: () => ({
    formatMoney: (amount: number) => `$${amount}`,
    formatSignedMoney: (amount: number) => `$${amount}`,
  }),
}));
jest.mock("./queries", () => ({
  useAccounts: jest.fn(),
  useBudgets: jest.fn(),
  useInsights: jest.fn(),
  useRecentTransactions: jest.fn(),
  useRefresh: () => ({ refreshing: false, onRefresh: jest.fn() }),
}));

const hooks = {
  accounts: jest.mocked(useAccounts),
  transactions: jest.mocked(useRecentTransactions),
  budgets: jest.mocked(useBudgets),
  insights: jest.mocked(useInsights),
};
type Name = keyof typeof hooks;

const loadedData: Record<Name, unknown> = {
  accounts: [{ id: "a", balance: 500 }],
  transactions: [],
  budgets: [],
  insights: { income: 0, outflow: 0, net: 0, outflowChangePercent: null },
};
const refetch: Record<Name, jest.Mock> = {
  accounts: jest.fn(),
  transactions: jest.fn(),
  budgets: jest.fn(),
  insights: jest.fn(),
};

/** Every query has loaded, except as `overrides` says. */
async function renderWith(overrides: Partial<Record<Name, object>> = {}) {
  for (const name of Object.keys(hooks) as Name[]) {
    hooks[name].mockReturnValue({
      data: loadedData[name],
      isError: false,
      isPaused: false,
      refetch: refetch[name],
      ...overrides[name],
    } as never);
  }
  await render(<DashboardScreen />);
}

describe("DashboardScreen", () => {
  beforeEach(() => jest.clearAllMocks());

  it.each(["accounts", "transactions", "budgets", "insights"] as const)(
    "shows progress, not totals, while %s loads",
    async (name) => {
      await renderWith({ [name]: { data: undefined } });
      expect(screen.getByLabelText("common.loading")).toBeOnTheScreen();
      expect(screen.queryByText("dashboard.totalNetWorth")).toBeNull();
      expect(screen.queryByText("$0")).toBeNull();
    },
  );

  it.each([
    ["a request failed", { isError: true }],
    ["offline with nothing cached", { isPaused: true }],
  ])("retries only what is missing when %s", async (_, state) => {
    await renderWith({ budgets: { data: undefined, ...state } });
    expect(screen.getByText("common.loadFailed")).toBeOnTheScreen();
    expect(screen.queryByText("$0")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "common.retry" }));
    expect(refetch.budgets).toHaveBeenCalledTimes(1);
    expect(refetch.accounts).not.toHaveBeenCalled();
  });

  it("keeps showing cached figures when a refresh fails", async () => {
    await renderWith({ insights: { isError: true } });
    expect(screen.getByText("dashboard.totalNetWorth")).toBeOnTheScreen();
    expect(screen.queryByText("common.loadFailed")).toBeNull();
  });

  it("shows a placeholder instead of zero totals when there are no accounts", async () => {
    await renderWith({ accounts: { data: [] } });
    expect(screen.getByText("accounts.empty")).toBeOnTheScreen();
    expect(screen.queryByText("dashboard.totalNetWorth")).toBeNull();
    expect(screen.queryByText("$0")).toBeNull();
  });

  it("shows placeholders for missing budgets and transactions", async () => {
    await renderWith();
    expect(screen.getByText("budgets.empty")).toBeOnTheScreen();
    expect(screen.getByText("dashboard.noTransactions")).toBeOnTheScreen();
  });
});
