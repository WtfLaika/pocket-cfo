import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import RecurringScreen from "@/app/recurring";

import { useRecurring } from "./queries";
import type { RecurringPayment } from "./types";

jest.mock("@shopify/flash-list", () => ({
  FlashList: jest.requireActual("react-native").FlatList,
}));
jest.mock("expo-router", () => ({ router: { back: jest.fn(), push: jest.fn() } }));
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
  useRecurring: jest.fn(),
  useRefresh: () => ({ refreshing: false, onRefresh: jest.fn() }),
}));

const refetch = jest.fn();

const scheduled: RecurringPayment = {
  id: "gym",
  merchant: "Gym",
  amount: 45,
  cadence: "monthly",
  direction: "outflow",
  nextDate: "2099-12-20T00:00:00.000Z",
  category: "Health",
  source: "scheduled",
  accountId: "acc",
  lastPostedAt: null,
};
const detected: RecurringPayment = {
  ...scheduled,
  id: "stream",
  merchant: "Streamflix",
  amount: 16,
  category: "Subscriptions",
  source: "detected",
  accountId: null,
};

async function renderWith(query: Partial<ReturnType<typeof useRecurring>>) {
  jest.mocked(useRecurring).mockReturnValue({
    data: undefined,
    isError: false,
    isPaused: false,
    refetch,
    ...query,
  } as ReturnType<typeof useRecurring>);
  await render(<RecurringScreen />);
}

describe("RecurringScreen", () => {
  beforeEach(() => jest.clearAllMocks());

  it("shows progress while loading", async () => {
    await renderWith({});
    expect(screen.getByLabelText("common.loading")).toBeOnTheScreen();
    expect(screen.queryByText("recurring.empty")).toBeNull();
  });

  it.each([
    ["the request failed", { isError: true }],
    ["offline with nothing cached", { isPaused: true }],
  ])("offers a retry when %s", async (_, query) => {
    await renderWith(query);
    expect(screen.getByText("common.loadFailed")).toBeOnTheScreen();
    expect(screen.queryByText("recurring.empty")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "common.retry" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("keeps showing cached payments when a refresh fails", async () => {
    await renderWith({ isError: true, data: [detected] });
    expect(screen.getByText("Streamflix")).toBeOnTheScreen();
    expect(screen.queryByText("common.loadFailed")).toBeNull();
  });

  it("invites the user to schedule a first payment", async () => {
    await renderWith({ data: [] });
    expect(screen.getByText("recurring.empty")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "recurring.addFirst" }));
    expect(router.push).toHaveBeenCalledWith("/recurring/new");
  });

  it("opens the new payment form from the + button", async () => {
    await renderWith({ data: [scheduled] });
    await fireEvent.press(
      screen.getByRole("button", { name: "recurring.addAccessibility" }),
    );
    expect(router.push).toHaveBeenCalledWith("/recurring/new");
  });

  it("lists scheduled payments with a monthly total and opens their detail", async () => {
    await renderWith({ data: [scheduled, detected] });
    expect(screen.getByText("recurring.perMonth")).toBeOnTheScreen();
    expect(screen.getByText("recurring.scheduledCount")).toBeOnTheScreen();
    expect(screen.queryByText("recurring.empty")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Gym" }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/recurring/[id]",
      params: { id: "gym" },
    });
  });

  it("shows detected payments as read-only", async () => {
    await renderWith({ data: [scheduled, detected] });
    expect(screen.getByText("recurring.detectedSection")).toBeOnTheScreen();
    expect(screen.getByText("recurring.detectedNote")).toBeOnTheScreen();
    expect(screen.getByText("Streamflix")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Streamflix" })).toBeNull();
  });

  it("keeps the first-payment prompt when only detected payments exist", async () => {
    await renderWith({ data: [detected] });
    expect(screen.getByText("recurring.empty")).toBeOnTheScreen();
    expect(screen.queryByText("recurring.perMonth")).toBeNull();
    expect(screen.getByText("Streamflix")).toBeOnTheScreen();
  });
});
