import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import BudgetsScreen from "@/app/(tabs)/budgets";

import { currentMonthUtc, shiftMonth } from "./month";
import { useBudgets } from "./queries";

jest.mock("@shopify/flash-list", () => ({
  FlashList: jest.requireActual("react-native").FlatList,
}));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@/components/budget-row", () => {
  const { Pressable, Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    BudgetRow: ({
      budget,
      onPress,
    }: {
      budget: { id: string; category: string };
      onPress: (budget: object) => void;
    }) => (
      <Pressable accessibilityRole="button" onPress={() => onPress(budget)}>
        <Text>{budget.category}</Text>
      </Pressable>
    ),
  };
});
jest.mock("@/hooks/use-app-colors", () => ({ useAppColors: () => ({ accent: "green" }) }));
jest.mock("./use-money-formatter", () => ({
  useMoneyFormatter: () => ({ formatMoney: (amount: number) => `$${amount}` }),
}));
jest.mock("./queries", () => ({
  useBudgets: jest.fn(),
  useRefresh: () => ({ refreshing: false, onRefresh: jest.fn() }),
}));

const refetch = jest.fn();

async function renderWith(query: Partial<ReturnType<typeof useBudgets>>) {
  jest.mocked(useBudgets).mockReturnValue({
    data: undefined,
    isError: false,
    isPaused: false,
    refetch,
    ...query,
  } as ReturnType<typeof useBudgets>);
  await render(<BudgetsScreen />);
}

describe("BudgetsScreen", () => {
  beforeEach(() => jest.clearAllMocks());

  it("shows no totals while loading", async () => {
    await renderWith({});
    expect(screen.getByLabelText("common.loading")).toBeOnTheScreen();
    expect(screen.queryByText("$0")).toBeNull();
  });

  it.each([
    ["the request failed", { isError: true }],
    ["offline with nothing cached", { isPaused: true }],
  ])("offers a retry instead of zero totals when %s", async (_, query) => {
    await renderWith(query);
    expect(screen.getByText("common.loadFailed")).toBeOnTheScreen();
    expect(screen.queryByText("budgets.totalPlanned")).toBeNull();
    expect(screen.queryByText("$0")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "common.retry" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("keeps showing cached figures when a refresh fails", async () => {
    await renderWith({
      isError: true,
      data: [{ id: "b", category: "Dining", limit: 100, spent: 40 }],
    });
    expect(screen.getByText("$100")).toBeOnTheScreen();
    expect(screen.getByText("$40")).toBeOnTheScreen();
    expect(screen.queryByText("common.loadFailed")).toBeNull();
  });

  it("shows real zero totals, and says so, when there are no budgets", async () => {
    await renderWith({ data: [] });
    expect(screen.getByText("budgets.empty")).toBeOnTheScreen();
    expect(screen.getAllByText("$0")).toHaveLength(2);
  });

  it("opens the new budget form from the + button", async () => {
    await renderWith({ data: [] });
    await fireEvent.press(screen.getByRole("button", { name: "budgets.addAccessibility" }));
    expect(router.push).toHaveBeenCalledWith("/budget/new");
  });

  it("opens a budget's detail for the month being viewed", async () => {
    await renderWith({ data: [{ id: "b1", category: "Dining", limit: 100, spent: 40 }] });
    await fireEvent.press(screen.getByText("Dining"));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/budget/[id]",
      params: { id: "b1", month: currentMonthUtc() },
    });
  });

  it("steps back through months, and cannot go past the current one", async () => {
    await renderWith({ data: [] });
    const next = screen.getByRole("button", { name: "budgets.nextMonth" });
    expect(useBudgets).toHaveBeenLastCalledWith(currentMonthUtc());
    expect(next).toBeDisabled();

    await fireEvent.press(screen.getByRole("button", { name: "budgets.previousMonth" }));
    expect(useBudgets).toHaveBeenLastCalledWith(shiftMonth(currentMonthUtc(), -1));
    expect(screen.getByRole("button", { name: "budgets.nextMonth" })).toBeEnabled();

    await fireEvent.press(screen.getByRole("button", { name: "budgets.nextMonth" }));
    expect(useBudgets).toHaveBeenLastCalledWith(currentMonthUtc());
  });
});
