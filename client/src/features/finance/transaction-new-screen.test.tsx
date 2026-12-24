import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import NewTransactionScreen from "@/app/transaction/new";

import { useAccounts, useCreateTransaction } from "./queries";

jest.mock("@shopify/flash-list", () => ({
  FlashList: jest.requireActual("react-native").FlatList,
}));
jest.mock("expo-router", () => ({ router: { back: jest.fn(), replace: jest.fn() } }));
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
jest.mock("./queries", () => ({
  useAccounts: jest.fn(),
  useCreateTransaction: jest.fn(),
}));

const mutate = jest.fn();

function setup(mutation: Partial<ReturnType<typeof useCreateTransaction>> = {}) {
  jest.mocked(useAccounts).mockReturnValue({
    data: [
      { id: "a1", name: "Checking" },
      { id: "a2", name: "Savings" },
    ],
  } as unknown as ReturnType<typeof useAccounts>);
  jest.mocked(useCreateTransaction).mockReturnValue({
    mutate,
    isPending: false,
    isError: false,
    error: null,
    ...mutation,
  } as unknown as ReturnType<typeof useCreateTransaction>);
}

const saveButton = () => screen.getByRole("button", { name: "common.saveTransaction" });
const fill = async (merchant: string, amount: string) => {
  await fireEvent.changeText(screen.getByLabelText("newTransaction.merchant"), merchant);
  await fireEvent.changeText(screen.getByLabelText("newTransaction.amount"), amount);
};

beforeEach(() => jest.clearAllMocks());

describe("NewTransactionScreen", () => {
  it("records an expense as a negative amount", async () => {
    setup();
    await render(<NewTransactionScreen />);
    await fill("Corner Cafe", "4.5");
    await fireEvent.press(screen.getByText("categories.Dining"));
    await fireEvent.press(screen.getByText("Savings"));
    await fireEvent.press(saveButton());

    expect(mutate).toHaveBeenCalledWith(
      {
        accountId: "a2",
        merchant: "Corner Cafe",
        category: "Dining",
        amount: -4.5,
        recurring: undefined,
      },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
    mutate.mock.calls[0]?.[1].onSuccess();
    expect(router.replace).toHaveBeenCalledWith("/(tabs)/transactions");
  });

  it("records income as a positive amount", async () => {
    setup();
    await render(<NewTransactionScreen />);
    await fill("Salary", "2500");
    await fireEvent.press(screen.getByText("categories.Income"));
    await fireEvent.press(saveButton());
    expect(mutate.mock.calls[0]?.[0]).toMatchObject({ category: "Income", amount: 2500 });
  });

  it("cannot save without a merchant and a positive amount", async () => {
    setup();
    await render(<NewTransactionScreen />);
    expect(saveButton()).toBeDisabled();
    await fill("Cafe", "0");
    expect(saveButton()).toBeDisabled();
    await fill("", "5");
    expect(saveButton()).toBeDisabled();
    await fill("Cafe", "5");
    expect(saveButton()).toBeEnabled();
  });

  describe("repeat switch", () => {
    it("is off by default and hides the schedule inputs", async () => {
      setup();
      await render(<NewTransactionScreen />);

      expect(screen.getByRole("switch", { name: "recurring.repeat" })).not.toBeChecked();
      expect(screen.queryByText("recurring.frequency")).toBeNull();
      expect(screen.queryByText("recurring.nextDate")).toBeNull();
    });

    it("shows the frequency and next payment inputs when turned on", async () => {
      setup();
      await render(<NewTransactionScreen />);
      await fireEvent.press(screen.getByRole("switch", { name: "recurring.repeat" }));

      expect(screen.getByRole("switch", { name: "recurring.repeat" })).toBeChecked();
      expect(screen.getByText("recurring.frequency")).toBeOnTheScreen();
      expect(screen.getByText("recurring.cadence.monthly")).toBeOnTheScreen();
      expect(screen.getByText("recurring.nextDate")).toBeOnTheScreen();
      expect(screen.getByText("recurring.repeatDateHint")).toBeOnTheScreen();

      await fireEvent.press(screen.getByRole("switch", { name: "recurring.repeat" }));
      expect(screen.queryByText("recurring.frequency")).toBeNull();
    });

    it("sends the schedule together with the transaction", async () => {
      setup();
      await render(<NewTransactionScreen />);
      await fill("Gym", "45");
      await fireEvent.press(screen.getByText("categories.Health"));
      await fireEvent.press(screen.getByRole("switch", { name: "recurring.repeat" }));
      await fireEvent.press(screen.getByText("recurring.cadence.quarterly"));
      await fireEvent.press(screen.getByText("recurring.nextDate"));
      await fireEvent.press(saveButton());

      expect(mutate.mock.calls[0]?.[0]).toEqual({
        accountId: "a1",
        merchant: "Gym",
        category: "Health",
        amount: -45,
        recurring: { cadence: "quarterly", nextDate: "2030-05-17" },
      });
    });

    it("suggests the next payment one frequency step from today", async () => {
      setup();
      await render(<NewTransactionScreen />);
      await fill("Gym", "45");
      await fireEvent.press(screen.getByRole("switch", { name: "recurring.repeat" }));
      await fireEvent.press(saveButton());

      expect(mutate.mock.calls[0]?.[0].recurring).toEqual({
        cadence: "monthly",
        nextDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      });
    });

    it("sends nothing extra once the switch is turned back off", async () => {
      setup();
      await render(<NewTransactionScreen />);
      await fill("Gym", "45");
      const toggle = () => screen.getByRole("switch", { name: "recurring.repeat" });
      await fireEvent.press(toggle());
      await fireEvent.press(toggle());
      await fireEvent.press(saveButton());

      expect(mutate.mock.calls[0]?.[0].recurring).toBeUndefined();
    });
  });

  it("shows a message when saving fails", async () => {
    setup({ isError: true });
    await render(<NewTransactionScreen />);
    expect(screen.getByText("newTransaction.saveFailed")).toBeOnTheScreen();
  });
});
