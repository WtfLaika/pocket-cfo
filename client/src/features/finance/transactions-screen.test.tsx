import { act, fireEvent, render, screen } from "@testing-library/react-native";

import TransactionsScreen from "@/app/(tabs)/transactions";

const mockResultsListMounted = jest.fn();

// FlashList keeps its scroll anchor for as long as it stays mounted, so these
// tests watch for the results list being mounted anew.
jest.mock("@shopify/flash-list", () => {
  const { createElement, useEffect } = jest.requireActual("react");
  const { FlatList } = jest.requireActual("react-native");
  return {
    FlashList: (props: { horizontal?: boolean }) => {
      useEffect(() => {
        if (!props.horizontal) mockResultsListMounted();
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []);
      return createElement(FlatList, props);
    },
  };
});
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
}));
jest.mock("@/components/screen-header", () => ({ ScreenHeader: () => null }));
jest.mock("@/components/transaction-row", () => ({ TransactionRow: () => null }));
jest.mock("@/i18n/labels", () => ({
  translateCategory: (_: unknown, category: string) => category,
}));
jest.mock("@/hooks/use-app-colors", () => ({
  useAppColors: () => ({ accent: "green", placeholder: "gray" }),
}));
jest.mock("./queries", () => ({
  useTransactions: () => ({ data: [], isPending: false, isError: false }),
  useRefresh: () => ({ refreshing: false, onRefresh: jest.fn() }),
}));

describe("TransactionsScreen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });
  afterEach(() => jest.useRealTimers());

  it("starts the results from the top when the category changes", async () => {
    await render(<TransactionsScreen />);
    expect(mockResultsListMounted).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByText("Dining"));
    expect(mockResultsListMounted).toHaveBeenCalledTimes(2);

    await fireEvent.press(screen.getByText("All"));
    expect(mockResultsListMounted).toHaveBeenCalledTimes(3);
  });

  it("starts the results from the top once a new search applies", async () => {
    await render(<TransactionsScreen />);

    await fireEvent.changeText(
      screen.getByPlaceholderText("transactions.searchPlaceholder"),
      "coffee",
    );
    expect(mockResultsListMounted).toHaveBeenCalledTimes(1);

    await act(() => jest.advanceTimersByTime(300));
    expect(mockResultsListMounted).toHaveBeenCalledTimes(2);
  });

  it("keeps the list when the same category is tapped again", async () => {
    await render(<TransactionsScreen />);

    await fireEvent.press(screen.getByText("All"));
    expect(mockResultsListMounted).toHaveBeenCalledTimes(1);
  });
});
