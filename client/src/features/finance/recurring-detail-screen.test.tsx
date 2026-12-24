import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { Alert } from "react-native";

import RecurringDetailScreen from "@/app/recurring/[id]";

import {
  useAccounts,
  useDeleteRecurring,
  useRecurring,
  useSkipRecurring,
} from "./queries";
import type { RecurringPayment } from "./types";

jest.mock("expo-router", () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => ({ id: "gym" }),
}));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
}));
jest.mock("@/hooks/use-app-colors", () => ({ useAppColors: () => ({ accent: "green" }) }));
jest.mock("./use-money-formatter", () => ({
  useMoneyFormatter: () => ({ formatMoney: (amount: number) => `$${amount}` }),
}));
jest.mock("./queries", () => ({
  useAccounts: jest.fn(),
  useDeleteRecurring: jest.fn(),
  useRecurring: jest.fn(),
  useSkipRecurring: jest.fn(),
}));

const skip = jest.fn();
const remove = jest.fn();

const gym: RecurringPayment = {
  id: "gym",
  merchant: "Gym",
  amount: 45,
  cadence: "monthly",
  direction: "outflow",
  nextDate: "2026-12-20T00:00:00.000Z",
  category: "Health",
  source: "scheduled",
  accountId: "a1",
  lastPostedAt: "2026-11-20T00:00:00.000Z",
};

function setup(payments: RecurringPayment[] | undefined, query: object = {}) {
  jest.mocked(useRecurring).mockReturnValue({
    data: payments,
    isError: false,
    isPaused: false,
    refetch: jest.fn(),
    ...query,
  } as unknown as ReturnType<typeof useRecurring>);
  jest.mocked(useAccounts).mockReturnValue({
    data: [{ id: "a1", name: "Checking" }],
  } as unknown as ReturnType<typeof useAccounts>);
  jest.mocked(useSkipRecurring).mockReturnValue({
    mutate: skip,
    isPending: false,
  } as unknown as ReturnType<typeof useSkipRecurring>);
  jest.mocked(useDeleteRecurring).mockReturnValue({
    mutate: remove,
    isPending: false,
  } as unknown as ReturnType<typeof useDeleteRecurring>);
}

/** Presses the confirm button of the alert that was just shown. */
function confirmAlert(label: string) {
  const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2];
  buttons?.find((button) => button.text === label)?.onPress?.();
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
});

describe("RecurringDetailScreen", () => {
  it("shows the payment, its account and when it was last posted", async () => {
    setup([gym]);
    await render(<RecurringDetailScreen />);

    expect(screen.getByText("Gym")).toBeOnTheScreen();
    expect(screen.getByText("$45")).toBeOnTheScreen();
    expect(screen.getByText("Checking")).toBeOnTheScreen();
    expect(screen.getByText("categories.Health")).toBeOnTheScreen();
    expect(screen.getByText("Nov 20, 2026")).toBeOnTheScreen();
  });

  it("says when a payment has never been posted", async () => {
    setup([{ ...gym, lastPostedAt: null }]);
    await render(<RecurringDetailScreen />);
    expect(screen.getByText("recurring.neverPosted")).toBeOnTheScreen();
  });

  it("opens the edit form", async () => {
    setup([gym]);
    await render(<RecurringDetailScreen />);

    await fireEvent.press(screen.getByRole("button", { name: "recurring.edit" }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/recurring/edit",
      params: { id: "gym" },
    });
  });

  it("skips the next payment only after confirmation", async () => {
    setup([gym]);
    await render(<RecurringDetailScreen />);

    await fireEvent.press(screen.getByRole("button", { name: "recurring.skipNext" }));
    expect(skip).not.toHaveBeenCalled();
    confirmAlert("recurring.skipNext");
    expect(skip).toHaveBeenCalledWith("gym", expect.any(Object));
  });

  it("deletes after confirmation and goes back", async () => {
    setup([gym]);
    await render(<RecurringDetailScreen />);

    await fireEvent.press(screen.getByRole("button", { name: "recurring.delete" }));
    expect(remove).not.toHaveBeenCalled();
    confirmAlert("common.delete");
    expect(remove).toHaveBeenCalledWith("gym", expect.any(Object));

    remove.mock.calls[0]?.[1].onSuccess();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("reports a failed delete", async () => {
    setup([gym]);
    await render(<RecurringDetailScreen />);
    await fireEvent.press(screen.getByRole("button", { name: "recurring.delete" }));
    confirmAlert("common.delete");

    remove.mock.calls[0]?.[1].onError();
    expect(Alert.alert).toHaveBeenLastCalledWith("recurring.deleteFailed");
  });

  it("says so when the payment no longer exists", async () => {
    setup([]);
    await render(<RecurringDetailScreen />);
    expect(screen.getByText("recurring.notFound")).toBeOnTheScreen();
  });

  it("does not open a detected payment", async () => {
    setup([{ ...gym, source: "detected", accountId: null }]);
    await render(<RecurringDetailScreen />);
    expect(screen.getByText("recurring.notFound")).toBeOnTheScreen();
  });

  it("offers a retry when loading fails", async () => {
    setup(undefined, { isError: true });
    await render(<RecurringDetailScreen />);
    expect(screen.getByText("common.loadFailed")).toBeOnTheScreen();
  });
});
