import { fireEvent, render, screen } from "@testing-library/react-native";

import AccountsScreen from "@/app/accounts";

import { useAccounts } from "./queries";

jest.mock("@shopify/flash-list", () => ({
  FlashList: jest.requireActual("react-native").FlatList,
}));
jest.mock("expo-router", () => ({ router: { back: jest.fn() } }));
jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
}));
jest.mock("@/components/account-row", () => ({ AccountRow: () => null }));
jest.mock("@/hooks/use-app-colors", () => ({ useAppColors: () => ({ accent: "green" }) }));
jest.mock("./queries", () => ({
  useAccounts: jest.fn(),
  useRefresh: () => ({ refreshing: false, onRefresh: jest.fn() }),
}));

const refetch = jest.fn();

async function renderWith(query: Partial<ReturnType<typeof useAccounts>>) {
  jest.mocked(useAccounts).mockReturnValue({
    data: undefined,
    isPending: false,
    isError: false,
    isPaused: false,
    refetch,
    ...query,
  } as ReturnType<typeof useAccounts>);
  await render(<AccountsScreen />);
}

describe("AccountsScreen", () => {
  beforeEach(() => jest.clearAllMocks());

  it("shows progress while loading, not an empty list", async () => {
    await renderWith({ isPending: true });
    expect(screen.getByLabelText("common.loading")).toBeOnTheScreen();
    expect(screen.queryByText("accounts.empty")).toBeNull();
  });

  it.each([
    ["the request failed", { isError: true }],
    ["offline with nothing cached", { isPending: true, isPaused: true }],
  ])("offers a retry when %s", async (_, query) => {
    await renderWith(query);
    expect(screen.getByText("common.loadFailed")).toBeOnTheScreen();
    expect(screen.queryByText("accounts.empty")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "common.retry" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("says when there are no accounts", async () => {
    await renderWith({ data: [] });
    expect(screen.getByText("accounts.empty")).toBeOnTheScreen();
    expect(screen.queryByText("common.loadFailed")).toBeNull();
  });
});
