import { act, fireEvent, render, screen } from "@testing-library/react-native";
import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import { AppState, Text, type AppStateStatus } from "react-native";

import { setLockEnabled } from "./authenticate";
import { LockGate } from "./lock-gate";
import { useSecurityStore } from "./security-store";

jest.mock("expo-secure-store", () => ({ getItem: jest.fn(() => null), setItem: jest.fn() }));
jest.mock("expo-local-authentication", () => ({ authenticateAsync: jest.fn() }));
jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
}));
jest.mock("@/features/auth/auth-store", () => {
  const { create } = jest.requireActual("zustand");
  return {
    useAuthStore: create(() => ({
      status: "signedIn",
      user: { onboardingCompleted: true },
      signOut: jest.fn(),
    })),
  };
});

const { useAuthStore } = jest.requireMock("@/features/auth/auth-store");
const authenticateAsync = jest.mocked(LocalAuthentication.authenticateAsync);
const prompt = { promptMessage: "p", fallbackLabel: "f" };

beforeEach(() => {
  useAuthStore.setState({ status: "signedIn" });
  useSecurityStore.setState({ enabled: false, locked: false });
});

describe("lock settings", () => {
  it.each([
    ["true", true],
    [null, false],
  ])("starts the app locked=%s when the saved choice is %s", (saved, locked) => {
    jest.isolateModules(() => {
      const secureStore = jest.requireMock<typeof SecureStore>("expo-secure-store");
      jest.mocked(secureStore.getItem).mockReturnValue(saved);
      const store = jest.requireActual<typeof import("./security-store")>("./security-store");
      expect(store.useSecurityStore.getState().locked).toBe(locked);
    });
  });

  it("is only turned on after the device owner confirms", async () => {
    authenticateAsync.mockResolvedValueOnce({ success: false, error: "user_cancel" });
    await setLockEnabled(true, prompt);
    expect(useSecurityStore.getState().enabled).toBe(false);

    authenticateAsync.mockResolvedValueOnce({ success: true });
    await setLockEnabled(true, prompt);
    expect(useSecurityStore.getState().enabled).toBe(true);
  });

  it("can be turned off on a device that lost its passcode, but not turned on", async () => {
    authenticateAsync.mockResolvedValue({ success: false, error: "passcode_not_set" });
    await setLockEnabled(true, prompt);
    expect(useSecurityStore.getState().enabled).toBe(false);

    useSecurityStore.setState({ enabled: true });
    await setLockEnabled(false, prompt);
    expect(useSecurityStore.getState().enabled).toBe(false);
  });
});

describe("LockGate", () => {
  let changeAppState: (state: AppStateStatus) => void;

  beforeEach(() => {
    jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
      changeAppState = listener;
      return { remove: jest.fn() };
    });
  });

  const renderGate = () =>
    render(
      <LockGate>
        <Text>balance</Text>
      </LockGate>,
    );

  it("locks when the app goes to the background", async () => {
    useSecurityStore.setState({ enabled: true });
    await renderGate();
    expect(screen.queryByText("lock.title")).toBeNull();

    await act(() => changeAppState("inactive"));
    expect(screen.queryByText("lock.title")).toBeNull();

    await act(() => changeAppState("background"));
    expect(screen.getByText("lock.title")).toBeTruthy();
    // The data underneath is hidden from screen readers too.
    expect(screen.queryByText("balance")).toBeNull();
  });

  it("does not lock after signing in if the app was backgrounded while signed out", async () => {
    useSecurityStore.setState({ enabled: true });
    useAuthStore.setState({ status: "signedOut" });
    await renderGate();

    await act(() => changeAppState("background"));
    await act(() => useAuthStore.setState({ status: "signedIn" }));

    expect(screen.queryByText("lock.title")).toBeNull();
  });

  it("keeps the lock on when signing out from the lock screen", async () => {
    useSecurityStore.setState({ enabled: true, locked: true });
    await renderGate();

    await fireEvent.press(screen.getByText("settings.signOut"));

    expect(useAuthStore.getState().signOut).toHaveBeenCalledTimes(1);
    expect(useSecurityStore.getState().enabled).toBe(true);
  });
});
