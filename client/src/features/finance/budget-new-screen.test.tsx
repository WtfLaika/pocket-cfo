import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import NewBudgetScreen from "@/app/budget/new";
import { ApiError } from "@/lib/api";

import { useBudgets, useCreateBudget } from "./queries";

jest.mock("@shopify/flash-list", () => ({
  FlashList: jest.requireActual("react-native").FlatList,
}));
jest.mock("expo-router", () => ({ router: { back: jest.fn() } }));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
}));
jest.mock("@/hooks/use-app-colors", () => ({ useAppColors: () => ({ placeholder: "gray" }) }));
jest.mock("@/features/auth/auth-store", () => ({
  selectCurrency: () => "USD",
  useAuthStore: (selector: (state: object) => unknown) => selector({}),
}));
jest.mock("./queries", () => ({ useBudgets: jest.fn(), useCreateBudget: jest.fn() }));

const mutate = jest.fn();

function setup(
  budgeted: string[] = [],
  mutation: Partial<ReturnType<typeof useCreateBudget>> = {},
) {
  jest.mocked(useBudgets).mockReturnValue({
    data: budgeted.map((category, index) => ({ id: `b${index}`, category, limit: 100, spent: 0 })),
    isError: false,
    isPaused: false,
    refetch: jest.fn(),
  } as unknown as ReturnType<typeof useBudgets>);
  jest.mocked(useCreateBudget).mockReturnValue({
    mutate,
    isPending: false,
    isError: false,
    error: null,
    ...mutation,
  } as unknown as ReturnType<typeof useCreateBudget>);
}

const saveButton = () => screen.getByRole("button", { name: "budgets.create" });

beforeEach(() => jest.clearAllMocks());

describe("NewBudgetScreen", () => {
  it("only offers categories that do not have a budget yet", async () => {
    setup(["Groceries", "Dining"]);
    await render(<NewBudgetScreen />);

    expect(screen.queryByText("categories.Groceries")).toBeNull();
    expect(screen.queryByText("categories.Dining")).toBeNull();
    expect(screen.getByText("categories.Transport")).toBeOnTheScreen();
    expect(screen.queryByText("categories.Income")).toBeNull();
  });

  it("says so when every category already has a budget", async () => {
    setup(["Groceries", "Dining", "Transport", "Subscriptions", "Utilities", "Software", "Health"]);
    await render(<NewBudgetScreen />);

    expect(screen.getByText("budgets.allBudgeted")).toBeOnTheScreen();
    expect(saveButton()).toBeDisabled();
  });

  it("cannot save without a positive limit", async () => {
    setup();
    await render(<NewBudgetScreen />);
    expect(saveButton()).toBeDisabled();

    await fireEvent.changeText(screen.getByLabelText("budgets.limit"), "0");
    expect(saveButton()).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText("budgets.limit"), "abc");
    expect(saveButton()).toBeDisabled();
  });

  it("creates the budget for the chosen category and closes the form", async () => {
    setup(["Groceries"]);
    await render(<NewBudgetScreen />);

    await fireEvent.press(screen.getByText("categories.Transport"));
    await fireEvent.changeText(screen.getByLabelText("budgets.limit"), "250.5");
    await fireEvent.press(saveButton());

    expect(mutate).toHaveBeenCalledWith(
      { category: "Transport", limit: 250.5 },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
    mutate.mock.calls[0]?.[1].onSuccess();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("defaults to the first free category", async () => {
    setup(["Groceries"]);
    await render(<NewBudgetScreen />);

    await fireEvent.changeText(screen.getByLabelText("budgets.limit"), "40");
    await fireEvent.press(saveButton());

    expect(mutate.mock.calls[0]?.[0]).toEqual({ category: "Dining", limit: 40 });
  });

  it("explains a duplicate (409) differently from other failures", async () => {
    setup([], { isError: true, error: new ApiError(409, "Conflict") });
    await render(<NewBudgetScreen />);
    expect(screen.getByText("budgets.alreadyExists")).toBeOnTheScreen();
  });

  it("shows a generic message for other failures", async () => {
    setup([], { isError: true, error: new ApiError(500, "Boom") });
    await render(<NewBudgetScreen />);
    expect(screen.getByText("budgets.saveFailed")).toBeOnTheScreen();
  });
});
