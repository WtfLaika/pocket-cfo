import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import SignInScreen from "@/app/sign-in";
import { ApiError } from "@/lib/api";

import { useAuthStore } from "./auth-store";

/** An ID token whose payload carries these claims (header and signature are placeholders). */
const idToken = (payload: object) =>
  `header.${btoa(JSON.stringify(payload)).replace(/=+$/, "")}.signature`;

// The token the stand-in picker below "returns"; tests change it.
const mockGoogleToken = { current: "" };

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: "en" } }),
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
}));
jest.mock("@/hooks/use-app-colors", () => ({ useAppColors: () => ({ placeholder: "gray" }) }));
jest.mock("@/components/logo-mark", () => ({ LogoMark: () => null }));
// A stand-in for Google's picker: pressing it "returns" an ID token.
jest.mock("@/features/auth/google", () => {
  const { Pressable, Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    googleSignInEnabled: true,
    GoogleSignInButton: ({ onIdToken }: { onIdToken: (token: string) => void }) => (
      <Pressable
        accessibilityRole="button"
        onPress={() => onIdToken(mockGoogleToken.current)}>
        <Text>google</Text>
      </Pressable>
    ),
  };
});
jest.mock("./auth-store", () => ({ useAuthStore: jest.fn() }));

const signInWithGoogle = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  mockGoogleToken.current = idToken({ email: "Ada@Example.com", sub: "1" });
  const actions = { signIn: jest.fn(), register: jest.fn(), signInWithGoogle };
  jest
    .mocked(useAuthStore)
    .mockImplementation(((selector: (state: typeof actions) => unknown) =>
      selector(actions)) as unknown as typeof useAuthStore);
});

async function tapGoogle() {
  await fireEvent.press(screen.getByText("google"));
}

const goToRegistration = async () => {
  signInWithGoogle.mockRejectedValueOnce(new ApiError(404, "No account"));
  await render(<SignInScreen />);
  await tapGoogle();
  await waitFor(() => expect(screen.getByText("auth.registerTitle")).toBeTruthy());
};

describe("Google on the sign-in screen", () => {
  it("sends someone with no account to the create-account form", async () => {
    signInWithGoogle.mockRejectedValueOnce(new ApiError(404, "No account"));
    await render(<SignInScreen />);
    expect(screen.getByText("auth.signInTitle")).toBeTruthy();

    await tapGoogle();

    // Signing in must not create an account by itself.
    expect(signInWithGoogle).toHaveBeenCalledWith(mockGoogleToken.current, false);
    await waitFor(() => expect(screen.getByText("auth.registerTitle")).toBeTruthy());
    expect(screen.getByText("auth.googleNotRegistered")).toBeTruthy();
  });

  it("fills in the email Google signed in with", async () => {
    await goToRegistration();

    // Lower-cased, like every address the app sends.
    expect(screen.getByDisplayValue("ada@example.com")).toBeTruthy();
  });

  it("replaces an address typed earlier with the Google one", async () => {
    signInWithGoogle.mockRejectedValueOnce(new ApiError(404, "No account"));
    await render(<SignInScreen />);
    // The email field comes first; the password field is empty too.
    await fireEvent.changeText(screen.getAllByDisplayValue("")[0]!, "typed@example.com");

    await tapGoogle();

    await waitFor(() => expect(screen.getByDisplayValue("ada@example.com")).toBeTruthy());
    expect(screen.queryByDisplayValue("typed@example.com")).toBeNull();
  });

  it("keeps what was typed when the token carries no readable email", async () => {
    mockGoogleToken.current = "not-a-readable-token";
    signInWithGoogle.mockRejectedValueOnce(new ApiError(404, "No account"));
    await render(<SignInScreen />);
    // The email field comes first; the password field is empty too.
    await fireEvent.changeText(screen.getAllByDisplayValue("")[0]!, "typed@example.com");

    await tapGoogle();

    await waitFor(() => expect(screen.getByText("auth.registerTitle")).toBeTruthy());
    expect(screen.getByDisplayValue("typed@example.com")).toBeTruthy();
  });

  it("creates the account when they choose Google on the create-account form", async () => {
    await goToRegistration();
    signInWithGoogle.mockResolvedValueOnce(undefined);

    await tapGoogle();

    expect(signInWithGoogle).toHaveBeenLastCalledWith(mockGoogleToken.current, true);
    expect(screen.queryByText("auth.googleNotRegistered")).toBeNull();
  });

  it("stays on sign-in, with the email untouched, for other failures", async () => {
    signInWithGoogle.mockRejectedValueOnce(new ApiError(409, "Exists"));
    await render(<SignInScreen />);

    await tapGoogle();

    await waitFor(() => expect(screen.getByText("auth.emailTaken")).toBeTruthy());
    expect(screen.getByText("auth.signInTitle")).toBeTruthy();
    expect(screen.queryByDisplayValue("ada@example.com")).toBeNull();
  });
});
