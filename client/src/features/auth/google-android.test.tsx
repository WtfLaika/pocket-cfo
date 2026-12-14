import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { GoogleSignin } from "@react-native-google-signin/google-signin";

jest.mock("@react-native-google-signin/google-signin", () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(),
    signIn: jest.fn(),
    signOut: jest.fn(),
  },
  isCancelledResponse: (response: { type: string }) => response.type === "cancelled",
}));
jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const WEB_ID = "123-web.apps.googleusercontent.com";
const google = jest.mocked(GoogleSignin);

// The module reads the client ID when it loads. Rendering needs the same React
// copy as the test renderer, so it is loaded once, here, with the ID set.
process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = WEB_ID;
const { GoogleSignInButton } = jest.requireActual<typeof import("./google.android")>(
  "./google.android",
);
const configuredOnLoad = jest.mocked(GoogleSignin.configure).mock.calls;

/** Loads a separate copy of the module, only to read what it exports. */
function enabledWith(webClientId: string | undefined): boolean {
  if (webClientId) process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = webClientId;
  else delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  let enabled = false;
  jest.isolateModules(() => {
    enabled = jest.requireActual<typeof import("./google.android")>(
      "./google.android",
    ).googleSignInEnabled;
  });
  return enabled;
}

const success = (idToken: string | null) => ({
  type: "success" as const,
  data: { idToken },
});

async function press() {
  const onIdToken = jest.fn();
  const onError = jest.fn();
  await render(<GoogleSignInButton onIdToken={onIdToken} onError={onError} />);
  await fireEvent.press(screen.getByRole("button"));
  return { onIdToken, onError };
}

describe("Google sign-in on Android", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    google.hasPlayServices.mockResolvedValue(true);
    google.signOut.mockResolvedValue(null);
  });

  it("is offered only when the Web client ID is set, and configures Google with it", () => {
    expect(configuredOnLoad).toEqual([[{ webClientId: WEB_ID }]]);
    expect(enabledWith(WEB_ID)).toBe(true);
    expect(enabledWith(undefined)).toBe(false);
  });

  it("hands the ID token to the app and forgets the Google account", async () => {
    google.signIn.mockResolvedValue(success("token-1") as never);
    const { onIdToken, onError } = await press();

    await waitFor(() => expect(onIdToken).toHaveBeenCalledWith("token-1"));
    expect(onError).not.toHaveBeenCalled();
    // Without this the next tap would reuse the account with no picker.
    expect(google.signOut).toHaveBeenCalledTimes(1);
  });

  it("stays quiet when the user cancels the picker", async () => {
    google.signIn.mockResolvedValue({ type: "cancelled", data: null } as never);
    const { onIdToken, onError } = await press();

    await waitFor(() => expect(google.signIn).toHaveBeenCalled());
    expect(onIdToken).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it("reports an error when Google returns no ID token", async () => {
    google.signIn.mockResolvedValue(success(null) as never);
    const { onIdToken, onError } = await press();

    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(onIdToken).not.toHaveBeenCalled();
  });

  it("reports an error when sign-in throws", async () => {
    google.signIn.mockRejectedValue(new Error("DEVELOPER_ERROR"));
    const { onIdToken, onError } = await press();

    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(onIdToken).not.toHaveBeenCalled();
  });
});
