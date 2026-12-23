import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { Alert } from "react-native";

import SettingsScreen from "@/app/(tabs)/settings";

import { useAuthStore } from "./auth-store";

jest.mock("@shopify/flash-list", () => ({
  FlashList: jest.requireActual("react-native").FlatList,
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { resolvedLanguage: "en", language: "en" },
  }),
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
}));
jest.mock("@/i18n", () => ({ setAppLanguage: jest.fn() }));
jest.mock("@/features/finance/queries", () => ({
  useAccounts: () => ({ data: [] }),
  useRecurring: () => ({ data: [] }),
  useSyncStatus: () => ({ data: { items: [] } }),
}));
jest.mock("@/features/security/authenticate", () => ({ setLockEnabled: jest.fn() }));
jest.mock("@/features/security/security-store", () => ({
  useSecurityStore: (selector: (state: object) => unknown) =>
    selector({ enabled: false, lock: jest.fn() }),
}));
jest.mock("./auth-store", () => ({ useAuthStore: jest.fn() }));

const signOutEverywhere = jest.fn();
const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);

type DialogButton = { text?: string; style?: string; onPress?: () => void };
const dialogButtons = (call: number): DialogButton[] =>
  (alert.mock.calls[call]?.[2] ?? []) as DialogButton[];

beforeEach(() => {
  jest.clearAllMocks();
  const state = {
    user: { displayName: "Ada", email: "ada@example.com" },
    signOut: jest.fn(),
    signOutEverywhere,
  };
  jest
    .mocked(useAuthStore)
    .mockImplementation(((selector: (value: typeof state) => unknown) =>
      selector(state)) as unknown as typeof useAuthStore);
});

describe("Settings: sign out of all devices", () => {
  it("asks first, and signs out everywhere only when confirmed", async () => {
    signOutEverywhere.mockResolvedValueOnce(undefined);
    await render(<SettingsScreen />);

    await fireEvent.press(screen.getByText("settings.signOutEverywhere"));

    expect(alert).toHaveBeenCalledTimes(1);
    expect(signOutEverywhere).not.toHaveBeenCalled();
    expect(dialogButtons(0).some((button) => button.style === "cancel")).toBe(true);

    dialogButtons(0).find((button) => button.style === "destructive")?.onPress?.();
    expect(signOutEverywhere).toHaveBeenCalledTimes(1);
  });

  it("tells the person when it could not be done, and stays signed in", async () => {
    signOutEverywhere.mockRejectedValueOnce(new Error("offline"));
    await render(<SettingsScreen />);
    await fireEvent.press(screen.getByText("settings.signOutEverywhere"));

    dialogButtons(0).find((button) => button.style === "destructive")?.onPress?.();

    await waitFor(() => expect(alert).toHaveBeenCalledTimes(2));
    expect(alert.mock.calls[1]?.[0]).toBe("settings.signOutEverywhereFailed");
  });
});

describe("Settings: language", () => {
  it("shows the current language and opens the language screen", async () => {
    await render(<SettingsScreen />);

    expect(screen.getByText("languages.en")).toBeTruthy();
    await fireEvent.press(screen.getByText("settings.language"));

    expect(router.push).toHaveBeenCalledWith("/language");
  });
});
