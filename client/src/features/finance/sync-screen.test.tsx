import { fireEvent, render, screen } from "@testing-library/react-native";

import SyncScreen from "@/app/sync";

import { useSyncStatus } from "./queries";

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
jest.mock("./queries", () => ({
  useSyncStatus: jest.fn(),
  useSyncAll: () => ({ isPending: false, isError: false, mutate: jest.fn() }),
}));

const refetch = jest.fn();

async function renderWith(query: Partial<ReturnType<typeof useSyncStatus>>) {
  jest.mocked(useSyncStatus).mockReturnValue({
    data: undefined,
    isError: false,
    isPaused: false,
    refetch,
    ...query,
  } as ReturnType<typeof useSyncStatus>);
  await render(<SyncScreen />);
}

describe("SyncScreen", () => {
  beforeEach(() => jest.clearAllMocks());

  it("claims no sync state while loading", async () => {
    await renderWith({});
    expect(screen.getByLabelText("common.loading")).toBeOnTheScreen();
    expect(screen.queryByText("sync.monitored")).toBeNull();
    expect(screen.queryByText("sync.neverSynced")).toBeNull();
  });

  it.each([
    ["the request failed", { isError: true }],
    ["offline with nothing cached", { isPaused: true }],
  ])("offers a retry when %s", async (_, query) => {
    await renderWith(query);
    expect(screen.getByText("common.loadFailed")).toBeOnTheScreen();
    expect(screen.queryByText("sync.monitored")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "common.retry" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("keeps showing the cached state when a refresh fails", async () => {
    await renderWith({
      isError: true,
      data: {
        overall: "SYNCED",
        items: [
          {
            accountId: "a",
            label: "Pocket CFO Checking",
            state: "SYNCED",
            detail: null,
            count: 0,
            lastSyncedAt: null,
          },
        ],
      },
    });
    expect(screen.getByText("sync.monitored")).toBeOnTheScreen();
    expect(screen.queryByText("common.loadFailed")).toBeNull();
  });

  it("shows a placeholder when there is nothing to sync", async () => {
    await renderWith({ data: { overall: "SYNCED", items: [] } });
    expect(screen.getByText("accounts.empty")).toBeOnTheScreen();
    expect(screen.queryByText("sync.monitored")).toBeNull();
    expect(screen.queryByText("sync.force")).toBeNull();
  });
});
