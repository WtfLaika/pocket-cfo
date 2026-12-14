import { fireEvent, render, screen } from "@testing-library/react-native";

import RecurringScreen from "@/app/recurring";

import { useRecurring } from "./queries";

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
jest.mock("@/hooks/use-app-colors", () => ({ useAppColors: () => ({ accent: "green" }) }));
jest.mock("./use-money-formatter", () => ({
  useMoneyFormatter: () => ({ formatMoney: (amount: number) => `$${amount}` }),
}));
jest.mock("./queries", () => ({
  useRecurring: jest.fn(),
  useRefresh: () => ({ refreshing: false, onRefresh: jest.fn() }),
}));

const refetch = jest.fn();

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
    await renderWith({
      isError: true,
      data: [
        {
          id: "r",
          merchant: "Streamflix",
          amount: 16,
          cadence: "monthly",
          direction: "outflow",
          nextDate: "2026-12-20T00:00:00.000Z",
          category: "Subscriptions",
        },
      ],
    });
    expect(screen.getByText("Streamflix")).toBeOnTheScreen();
    expect(screen.queryByText("common.loadFailed")).toBeNull();
  });

  it("says when there are no recurring payments", async () => {
    await renderWith({ data: [] });
    expect(screen.getByText("recurring.empty")).toBeOnTheScreen();
  });
});
