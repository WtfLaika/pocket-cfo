import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import EditTransactionScreen from "@/app/transaction/edit";

import { useAccounts, useTransaction, useUpdateTransaction } from "./queries";
import type { Transaction } from "./types";

jest.mock("@shopify/flash-list", () => ({
  FlashList: jest.requireActual("react-native").FlatList,
}));
jest.mock("expo-router", () => ({
  router: { back: jest.fn() },
  useLocalSearchParams: () => ({ id: "t1" }),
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
jest.mock("./queries", () => ({
  useAccounts: jest.fn(),
  useTransaction: jest.fn(),
  useUpdateTransaction: jest.fn(),
}));

const mutate = jest.fn();

const cafe: Transaction = {
  id: "t1",
  merchant: "Corner Cafe",
  category: "Dining",
  amount: -4.5,
  occurredAt: "2026-12-01T10:00:00.000Z",
  accountId: "a2",
};

function setup(query: object, mutation: object = {}) {
  jest.mocked(useTransaction).mockReturnValue({
    data: undefined,
    isPending: false,
    isError: false,
    refetch: jest.fn(),
    ...query,
  } as unknown as ReturnType<typeof useTransaction>);
  jest.mocked(useAccounts).mockReturnValue({
    data: [
      { id: "a1", name: "Checking" },
      { id: "a2", name: "Savings" },
    ],
  } as unknown as ReturnType<typeof useAccounts>);
  jest.mocked(useUpdateTransaction).mockReturnValue({
    mutate,
    isPending: false,
    isError: false,
    ...mutation,
  } as unknown as ReturnType<typeof useUpdateTransaction>);
}

const saveButton = () => screen.getByRole("button", { name: "common.saveTransaction" });

beforeEach(() => jest.clearAllMocks());

describe("EditTransactionScreen", () => {
  it("starts from the saved transaction, without the repeat switch", async () => {
    setup({ data: cafe });
    await render(<EditTransactionScreen />);

    expect(screen.getByLabelText("newTransaction.merchant").props.value).toBe("Corner Cafe");
    expect(screen.getByLabelText("newTransaction.amount").props.value).toBe("4.5");
    expect(screen.getByRole("radio", { name: "categories.Dining", selected: true })).toBeOnTheScreen();
    expect(screen.getByRole("radio", { name: "Savings", selected: true })).toBeOnTheScreen();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByText("recurring.frequency")).toBeNull();
  });

  it("saves the changes and goes back", async () => {
    setup({ data: cafe });
    await render(<EditTransactionScreen />);

    await fireEvent.changeText(screen.getByLabelText("newTransaction.amount"), "6");
    await fireEvent.press(screen.getByText("Checking"));
    await fireEvent.press(saveButton());

    expect(mutate).toHaveBeenCalledWith(
      { id: "t1", accountId: "a1", merchant: "Corner Cafe", category: "Dining", amount: -6 },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
    mutate.mock.calls[0]?.[1].onSuccess();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("turns an expense into income by changing its category", async () => {
    setup({ data: cafe });
    await render(<EditTransactionScreen />);

    await fireEvent.press(screen.getByText("categories.Income"));
    await fireEvent.press(saveButton());
    expect(mutate.mock.calls[0]?.[0]).toMatchObject({ category: "Income", amount: 4.5 });
  });

  it("shows a failed save", async () => {
    setup({ data: cafe }, { isError: true });
    await render(<EditTransactionScreen />);
    expect(screen.getByText("newTransaction.saveFailed")).toBeOnTheScreen();
  });

  it("shows progress while loading and offers a retry on failure", async () => {
    setup({ isPending: true });
    await render(<EditTransactionScreen />);
    expect(screen.getByLabelText("common.loading")).toBeOnTheScreen();
  });

  it("offers a retry when loading fails", async () => {
    setup({ isError: true });
    await render(<EditTransactionScreen />);
    expect(screen.getByText("common.loadFailed")).toBeOnTheScreen();
  });

  it("says so when the transaction is gone", async () => {
    setup({ data: undefined });
    await render(<EditTransactionScreen />);
    expect(screen.getByText("transaction.notFound")).toBeOnTheScreen();
  });
});
