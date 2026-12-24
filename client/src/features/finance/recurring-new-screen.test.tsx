import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import NewRecurringScreen from "@/app/recurring/new";

import { useAccounts, useCreateRecurring } from "./queries";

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
jest.mock("@/hooks/use-app-colors", () => ({
  useAppColors: () => ({ placeholder: "gray", accent: "green" }),
}));
jest.mock("@/features/auth/auth-store", () => ({
  selectCurrency: () => "USD",
  useAuthStore: (selector: (state: object) => unknown) => selector({}),
}));
// The native picker can't render in Jest; pressing the field "picks" 17 May 2030.
jest.mock("@/components/date-field", () => {
  const { Pressable, Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    DateField: ({ label, onChange }: { label: string; onChange: (date: Date) => void }) => (
      <Pressable accessibilityRole="button" onPress={() => onChange(new Date(2030, 4, 17))}>
        <Text>{label}</Text>
      </Pressable>
    ),
  };
});
jest.mock("./queries", () => ({ useAccounts: jest.fn(), useCreateRecurring: jest.fn() }));

const mutate = jest.fn();
const accounts = [
  { id: "a1", name: "Checking" },
  { id: "a2", name: "Savings" },
];

function setup(
  options: { accounts?: typeof accounts } = {},
  mutation: Partial<ReturnType<typeof useCreateRecurring>> = {},
) {
  jest.mocked(useAccounts).mockReturnValue({
    data: options.accounts ?? accounts,
  } as unknown as ReturnType<typeof useAccounts>);
  jest.mocked(useCreateRecurring).mockReturnValue({
    mutate,
    isPending: false,
    isError: false,
    error: null,
    ...mutation,
  } as unknown as ReturnType<typeof useCreateRecurring>);
}

const saveButton = () => screen.getByRole("button", { name: "recurring.create" });
const fill = async (name: string, amount: string) => {
  await fireEvent.changeText(screen.getByLabelText("recurring.name"), name);
  await fireEvent.changeText(screen.getByLabelText("newTransaction.amount"), amount);
};

beforeEach(() => jest.clearAllMocks());

describe("NewRecurringScreen", () => {
  it("cannot save without a name and a positive amount", async () => {
    setup();
    await render(<NewRecurringScreen />);
    expect(saveButton()).toBeDisabled();

    await fill("Rent", "0");
    expect(saveButton()).toBeDisabled();
    await fill("Rent", "abc");
    expect(saveButton()).toBeDisabled();
    await fill("   ", "950");
    expect(saveButton()).toBeDisabled();
    await fill("Rent", "950");
    expect(saveButton()).toBeEnabled();
  });

  it("schedules a payment as a negative amount and closes the form", async () => {
    setup();
    await render(<NewRecurringScreen />);

    await fill("  Rent ", "950.5");
    await fireEvent.press(screen.getByText("categories.Utilities"));
    await fireEvent.press(screen.getByText("recurring.cadence.weekly"));
    await fireEvent.press(screen.getByText("Savings"));
    await fireEvent.press(screen.getByText("recurring.firstDate"));
    await fireEvent.press(saveButton());

    expect(mutate).toHaveBeenCalledWith(
      {
        accountId: "a2",
        merchant: "Rent",
        category: "Utilities",
        amount: -950.5,
        cadence: "weekly",
        startDate: "2030-05-17",
      },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
    mutate.mock.calls[0]?.[1].onSuccess();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("defaults to a monthly payment from the first account, starting today", async () => {
    setup();
    await render(<NewRecurringScreen />);
    await fill("Netflix", "15.49");
    await fireEvent.press(saveButton());

    expect(mutate.mock.calls[0]?.[0]).toMatchObject({
      accountId: "a1",
      category: "Subscriptions",
      cadence: "monthly",
      amount: -15.49,
      startDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });
  });

  it("keeps income positive", async () => {
    setup();
    await render(<NewRecurringScreen />);
    await fill("Salary", "2500");
    await fireEvent.press(screen.getByText("categories.Income"));
    await fireEvent.press(saveButton());

    expect(mutate.mock.calls[0]?.[0]).toMatchObject({ category: "Income", amount: 2500 });
  });

  it("needs an account", async () => {
    setup({ accounts: [] });
    await render(<NewRecurringScreen />);
    await fill("Rent", "950");

    expect(screen.getByText("newTransaction.noAccounts")).toBeOnTheScreen();
    expect(saveButton()).toBeDisabled();
  });

  it("shows a message when saving fails", async () => {
    setup({}, { isError: true });
    await render(<NewRecurringScreen />);
    expect(screen.getByText("recurring.saveFailed")).toBeOnTheScreen();
  });
});
