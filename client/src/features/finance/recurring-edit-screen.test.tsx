import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import EditRecurringScreen from "@/app/recurring/edit";

import { useAccounts, useRecurring, useUpdateRecurring } from "./queries";
import type { RecurringPayment } from "./types";

jest.mock("@shopify/flash-list", () => ({
  FlashList: jest.requireActual("react-native").FlatList,
}));
jest.mock("expo-router", () => ({
  router: { back: jest.fn() },
  useLocalSearchParams: () => ({ id: "gym" }),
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
jest.mock("@/components/date-field", () => {
  const { Pressable, Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    DateField: ({ label, onChange }: { label: string; onChange: (date: Date) => void }) => (
      <Pressable accessibilityRole="button" onPress={() => onChange(new Date(2031, 0, 9))}>
        <Text>{label}</Text>
      </Pressable>
    ),
  };
});
jest.mock("./queries", () => ({
  useAccounts: jest.fn(),
  useRecurring: jest.fn(),
  useUpdateRecurring: jest.fn(),
}));

const mutate = jest.fn();

const gym: RecurringPayment = {
  id: "gym",
  merchant: "Gym",
  amount: 45,
  cadence: "monthly",
  direction: "outflow",
  nextDate: "2099-12-20T00:00:00.000Z",
  category: "Health",
  source: "scheduled",
  accountId: "a2",
  lastPostedAt: null,
};

function setup(payments: RecurringPayment[] | undefined) {
  jest.mocked(useRecurring).mockReturnValue({
    data: payments,
    isError: false,
    isPaused: false,
    refetch: jest.fn(),
  } as unknown as ReturnType<typeof useRecurring>);
  jest.mocked(useAccounts).mockReturnValue({
    data: [
      { id: "a1", name: "Checking" },
      { id: "a2", name: "Savings" },
    ],
  } as unknown as ReturnType<typeof useAccounts>);
  jest.mocked(useUpdateRecurring).mockReturnValue({
    mutate,
    isPending: false,
    isError: false,
    error: null,
  } as unknown as ReturnType<typeof useUpdateRecurring>);
}

const saveButton = () => screen.getByRole("button", { name: "recurring.save" });

beforeEach(() => jest.clearAllMocks());

describe("EditRecurringScreen", () => {
  it("starts from the saved values", async () => {
    setup([gym]);
    await render(<EditRecurringScreen />);

    expect(screen.getByLabelText("recurring.name").props.value).toBe("Gym");
    expect(screen.getByLabelText("newTransaction.amount").props.value).toBe("45");
    expect(screen.getByRole("radio", { name: "Savings", selected: true })).toBeOnTheScreen();
    expect(
      screen.getByRole("radio", { name: "recurring.cadence.monthly", selected: true }),
    ).toBeOnTheScreen();
  });

  it("leaves the schedule alone when only other fields change", async () => {
    setup([gym]);
    await render(<EditRecurringScreen />);

    await fireEvent.changeText(screen.getByLabelText("newTransaction.amount"), "50");
    await fireEvent.press(saveButton());

    expect(mutate).toHaveBeenCalledWith(
      {
        id: "gym",
        accountId: "a2",
        merchant: "Gym",
        category: "Health",
        amount: -50,
        cadence: undefined,
        nextDate: undefined,
      },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
    mutate.mock.calls[0]?.[1].onSuccess();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("sends the cadence and date only when they changed", async () => {
    setup([gym]);
    await render(<EditRecurringScreen />);

    await fireEvent.press(screen.getByText("recurring.cadence.yearly"));
    await fireEvent.press(screen.getByText("recurring.nextDate"));
    await fireEvent.press(saveButton());

    expect(mutate.mock.calls[0]?.[0]).toMatchObject({
      cadence: "yearly",
      nextDate: "2031-01-09",
    });
  });

  it("says so when the payment is gone", async () => {
    setup([]);
    await render(<EditRecurringScreen />);
    expect(screen.getByText("recurring.notFound")).toBeOnTheScreen();
  });

  it("does not edit detected payments", async () => {
    setup([{ ...gym, source: "detected", accountId: null }]);
    await render(<EditRecurringScreen />);
    expect(screen.getByText("recurring.notFound")).toBeOnTheScreen();
  });
});
