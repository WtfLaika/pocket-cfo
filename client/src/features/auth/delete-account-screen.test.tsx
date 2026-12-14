import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Alert } from "react-native";

import DeleteAccountScreen from "@/app/delete-account";
import { ApiError, NetworkError } from "@/lib/api";

import { useAuthStore } from "./auth-store";

jest.mock("expo-router", () => ({ router: { back: jest.fn() } }));
jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
}));
jest.mock("@/hooks/use-app-colors", () => ({ useAppColors: () => ({ placeholder: "gray" }) }));
jest.mock("./auth-store", () => ({ useAuthStore: jest.fn() }));

const deleteAccount = jest.fn();
const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);

/** Presses the destructive button of the confirmation dialog. */
async function confirmDialog() {
  const buttons = alert.mock.calls.at(-1)?.[2] ?? [];
  const destructive = buttons.find((button) => button.style === "destructive");
  await destructive?.onPress?.();
}

beforeEach(() => {
  jest.clearAllMocks();
  const actions = { deleteAccount };
  jest
    .mocked(useAuthStore)
    .mockImplementation(((selector: (state: typeof actions) => unknown) =>
      selector(actions)) as unknown as typeof useAuthStore);
});

describe("DeleteAccountScreen", () => {
  it("asks for the password before anything else happens", async () => {
    await render(<DeleteAccountScreen />);

    await fireEvent.press(screen.getByText("deleteAccount.submit"));

    expect(screen.getByText("deleteAccount.passwordRequired")).toBeTruthy();
    expect(alert).not.toHaveBeenCalled();
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it("deletes with the password only after the dialog is confirmed", async () => {
    deleteAccount.mockResolvedValueOnce(undefined);
    await render(<DeleteAccountScreen />);
    await fireEvent.changeText(screen.getByDisplayValue(""), "correct-horse");

    await fireEvent.press(screen.getByText("deleteAccount.submit"));
    expect(alert).toHaveBeenCalledTimes(1);
    expect(deleteAccount).not.toHaveBeenCalled();

    await confirmDialog();
    expect(deleteAccount).toHaveBeenCalledWith({ password: "correct-horse" });
  });

  it("does nothing when the dialog is dismissed", async () => {
    await render(<DeleteAccountScreen />);
    await fireEvent.changeText(screen.getByDisplayValue(""), "correct-horse");

    await fireEvent.press(screen.getByText("deleteAccount.submit"));
    const buttons = alert.mock.calls.at(-1)?.[2] ?? [];
    expect(buttons.find((button) => button.style === "cancel")).toBeTruthy();

    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it("offers no Google confirmation", async () => {
    await render(<DeleteAccountScreen />);

    expect(screen.queryByText("deleteAccount.withGoogle")).toBeNull();
  });

  it.each([
    [new ApiError(403, "Could not confirm"), "deleteAccount.wrongConfirmation"],
    [new ApiError(429, "Too many"), "auth.tooManyAttempts"],
    [new NetworkError(), "auth.networkError"],
    [new ApiError(500, "Boom"), "deleteAccount.failed"],
  ])("explains a refusal (%s) and lets the person try again", async (failure, message) => {
    deleteAccount.mockRejectedValueOnce(failure);
    await render(<DeleteAccountScreen />);
    await fireEvent.changeText(screen.getByDisplayValue(""), "wrong-password");
    await fireEvent.press(screen.getByText("deleteAccount.submit"));

    await confirmDialog();

    await waitFor(() => expect(screen.getByText(message)).toBeTruthy());
    // The button is usable again.
    expect(screen.getByText("deleteAccount.submit")).toBeTruthy();
  });
});
