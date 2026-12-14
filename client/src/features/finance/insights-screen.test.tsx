import { fireEvent, render, screen } from "@testing-library/react-native";

import InsightsScreen from "@/app/(tabs)/insights";

import { useInsights } from "./queries";

jest.mock("@shopify/flash-list", () => ({
  FlashList: jest.requireActual("react-native").FlatList,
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
  useInsights: jest.fn(),
  useRefresh: () => ({ refreshing: false, onRefresh: jest.fn() }),
}));

const refetch = jest.fn();

async function renderWith(query: Partial<ReturnType<typeof useInsights>>) {
  jest.mocked(useInsights).mockReturnValue({
    data: undefined,
    isError: false,
    isPaused: false,
    refetch,
    ...query,
  } as ReturnType<typeof useInsights>);
  await render(<InsightsScreen />);
}

describe("InsightsScreen", () => {
  beforeEach(() => jest.clearAllMocks());

  it("shows no figures while loading", async () => {
    await renderWith({});
    expect(screen.getByLabelText("common.loading")).toBeOnTheScreen();
    expect(screen.queryByText("$0")).toBeNull();
    expect(screen.queryByText("insights.noSpending")).toBeNull();
  });

  it.each([
    ["the request failed", { isError: true }],
    ["offline with nothing cached", { isPaused: true }],
  ])("offers a retry instead of zero figures when %s", async (_, query) => {
    await renderWith(query);
    expect(screen.getByText("common.loadFailed")).toBeOnTheScreen();
    expect(screen.queryByText("$0")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "common.retry" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("keeps showing cached figures when a refresh fails", async () => {
    await renderWith({
      isError: true,
      data: {
        income: 250,
        outflow: 90,
        net: 160,
        incomeChangePercent: null,
        outflowChangePercent: null,
        periodStart: "2026-11-08T00:00:00.000Z",
        periodEnd: "2026-12-08T00:00:00.000Z",
        trend: [],
        topCategories: [],
      },
    });
    expect(screen.getByText("$250")).toBeOnTheScreen();
    expect(screen.queryByText("common.loadFailed")).toBeNull();
  });

  it("shows a placeholder instead of zero figures when there is no activity", async () => {
    await renderWith({
      data: {
        income: 0,
        outflow: 0,
        net: 0,
        incomeChangePercent: null,
        outflowChangePercent: null,
        periodStart: "2026-11-08T00:00:00.000Z",
        periodEnd: "2026-12-08T00:00:00.000Z",
        trend: [0, 0],
        topCategories: [],
      },
    });
    expect(screen.getByText("insights.noActivity")).toBeOnTheScreen();
    expect(screen.queryByText("$0")).toBeNull();
    expect(screen.queryByText("insights.spendingTrend")).toBeNull();
  });
});
