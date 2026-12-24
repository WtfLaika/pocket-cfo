import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { Alert } from "react-native";

import BudgetDetailScreen from "@/app/budget/[id]";

import { monthRangeIso } from "./month";
import {
  useBudgets,
  useDeleteBudget,
  useTransactions,
  useUpdateBudget,
} from "./queries";

jest.mock("@shopify/flash-list", () => ({
  FlashList: jest.requireActual("react-native").FlatList,
}));
jest.mock("expo-router", () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => ({ id: "b1", month: "2026-02" }),
}));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
}));
jest.mock("@/hooks/use-app-colors", () => ({
  useAppColors: () => ({ placeholder: "gray", accent: "green" }),
}));
jest.mock("@/features/auth/auth-store", () => ({
  selectCurrency: () => "USD",
  useAuthStore: (selector: (state: object) => unknown) => selector({}),
}));
jest.mock("@/components/transaction-row", () => {
  const { Pressable, Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    TransactionRow: ({
      transaction,
      onPress,
    }: {
      transaction: { merchant: string };
      onPress: () => void;
    }) => (
      <Pressable onPress={onPress}>
        <Text>{transaction.merchant}</Text>
      </Pressable>
    ),
  };
});
jest.mock("./use-money-formatter", () => ({
  useMoneyFormatter: () => ({ formatMoney: (amount: number) => `$${amount}` }),
}));
jest.mock("./queries", () => ({
  useBudgets: jest.fn(),
  useDeleteBudget: jest.fn(),
  useTransactions: jest.fn(),
  useUpdateBudget: jest.fn(),
}));

const updateMutate = jest.fn();
const deleteMutate = jest.fn();
const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);

function setup({
  budgets = [{ id: "b1", category: "Dining", limit: 100, spent: 40 }],
  transactions = [{ id: "t1", merchant: "Corner Cafe" }],
}: { budgets?: object[] | undefined; transactions?: object[] } = {}) {
  jest.mocked(useBudgets).mockReturnValue({
    data: budgets,
    isError: false,
    isPaused: false,
    refetch: jest.fn(),
  } as unknown as ReturnType<typeof useBudgets>);
  jest.mocked(useTransactions).mockReturnValue({
    data: transactions,
    isPending: false,
    isError: false,
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: jest.fn(),
    refetch: jest.fn(),
  } as unknown as ReturnType<typeof useTransactions>);
  jest.mocked(useUpdateBudget).mockReturnValue({
    mutate: updateMutate,
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useUpdateBudget>);
  jest.mocked(useDeleteBudget).mockReturnValue({
    mutate: deleteMutate,
    isPending: false,
  } as unknown as ReturnType<typeof useDeleteBudget>);
}

const saveButton = () => screen.getByRole("button", { name: "budgets.saveLimit" });

beforeEach(() => jest.clearAllMocks());

describe("BudgetDetailScreen", () => {
  it("shows progress for the month in the link", async () => {
    setup();
    await render(<BudgetDetailScreen />);

    expect(useBudgets).toHaveBeenCalledWith("2026-02");
    expect(screen.getByText("budgets.remaining")).toBeOnTheScreen();
    expect(screen.getByText("40%")).toBeOnTheScreen();
  });

  it("flags an overspent budget", async () => {
    setup({ budgets: [{ id: "b1", category: "Dining", limit: 100, spent: 130 }] });
    await render(<BudgetDetailScreen />);

    expect(screen.getByText("budgets.overBy")).toBeOnTheScreen();
    expect(screen.queryByText("budgets.remaining")).toBeNull();
  });

  it("lists that month's expenses for the category, and opens one", async () => {
    setup();
    await render(<BudgetDetailScreen />);

    expect(useTransactions).toHaveBeenLastCalledWith(
      { category: "DINING", type: "expense", limit: 20, ...monthRangeIso("2026-02") },
      { enabled: true },
    );
    await fireEvent.press(screen.getByText("Corner Cafe"));
    expect(router.push).toHaveBeenCalledWith("/transaction/t1");
  });

  it("says so when nothing was spent in the category", async () => {
    setup({ transactions: [] });
    await render(<BudgetDetailScreen />);
    expect(screen.getByText("budgets.noTransactions")).toBeOnTheScreen();
  });

  it("saves a changed limit, and only a valid changed one", async () => {
    setup();
    await render(<BudgetDetailScreen />);
    expect(saveButton()).toBeDisabled();

    await fireEvent.changeText(screen.getByLabelText("budgets.limit"), "0");
    expect(saveButton()).toBeDisabled();

    await fireEvent.changeText(screen.getByLabelText("budgets.limit"), "150");
    await fireEvent.press(saveButton());
    expect(updateMutate).toHaveBeenCalledWith(
      { id: "b1", limit: 150 },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  it("deletes only after confirmation, then goes back", async () => {
    setup();
    await render(<BudgetDetailScreen />);

    await fireEvent.press(screen.getByText("common.delete"));
    expect(alert).toHaveBeenCalledTimes(1);
    expect(deleteMutate).not.toHaveBeenCalled();

    const buttons = (alert.mock.calls[0]?.[2] ?? []) as { style?: string; onPress?: () => void }[];
    buttons.find((button) => button.style === "destructive")?.onPress?.();
    expect(deleteMutate).toHaveBeenCalledWith("b1", expect.objectContaining({ onSuccess: expect.any(Function) }));

    deleteMutate.mock.calls[0]?.[1].onSuccess();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("shows a not-found message for an unknown budget and loads no transactions", async () => {
    setup({ budgets: [] });
    await render(<BudgetDetailScreen />);

    expect(screen.getByText("budgets.notFound")).toBeOnTheScreen();
    expect(useTransactions).toHaveBeenLastCalledWith(expect.anything(), { enabled: false });
  });
});
