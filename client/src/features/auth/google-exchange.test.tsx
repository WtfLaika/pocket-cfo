import { render } from "@testing-library/react-native";
import * as AuthSession from "expo-auth-session";

let mockResponse: unknown = null;

jest.mock("expo-auth-session", () => ({
  makeRedirectUri: jest.fn(() => "redirect"),
  useAutoDiscovery: () => ({ tokenEndpoint: "https://token" }),
  useAuthRequest: () => [{ codeVerifier: "verifier" }, mockResponse, jest.fn()],
  exchangeCodeAsync: jest.fn(),
}));
jest.mock("expo-web-browser", () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const success = (code: string) => ({ type: "success", params: { code } });

describe("Google code exchange", () => {
  beforeAll(() => {
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = "123-ios.apps.googleusercontent.com";
  });

  beforeEach(() => {
    mockResponse = null;
    jest.mocked(AuthSession.exchangeCodeAsync).mockReset();
    jest
      .mocked(AuthSession.exchangeCodeAsync)
      .mockResolvedValue({ idToken: "id-token" } as AuthSession.TokenResponse);
  });

  const load = () => jest.requireActual<typeof import("./google")>("./google");

  it("sends an authorization code only once, even if the effect runs again", async () => {
    const { GoogleSignInButton } = load();
    const onIdToken = jest.fn();
    const view = await render(<GoogleSignInButton onIdToken={onIdToken} onError={jest.fn()} />);

    // A new response object carrying the same code, as after a Fast Refresh.
    mockResponse = success("code-1");
    await view.rerender(<GoogleSignInButton onIdToken={onIdToken} onError={jest.fn()} />);
    mockResponse = success("code-1");
    await view.rerender(<GoogleSignInButton onIdToken={onIdToken} onError={jest.fn()} />);

    expect(AuthSession.exchangeCodeAsync).toHaveBeenCalledTimes(1);
    expect(onIdToken).toHaveBeenCalledTimes(1);
  });

  it("exchanges a new code from a later attempt", async () => {
    const { GoogleSignInButton } = load();
    const view = await render(<GoogleSignInButton onIdToken={jest.fn()} onError={jest.fn()} />);

    mockResponse = success("code-1");
    await view.rerender(<GoogleSignInButton onIdToken={jest.fn()} onError={jest.fn()} />);
    mockResponse = success("code-2");
    await view.rerender(<GoogleSignInButton onIdToken={jest.fn()} onError={jest.fn()} />);

    expect(AuthSession.exchangeCodeAsync).toHaveBeenCalledTimes(2);
  });
});
