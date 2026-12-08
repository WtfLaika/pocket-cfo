import { render } from "@testing-library/react-native";
import * as AuthSession from "expo-auth-session";

import appConfig from "../../../app.config";
import { redirectSystemPath } from "@/app/+native-intent";

jest.mock("expo-auth-session", () => ({
  makeRedirectUri: jest.fn(() => "unused"),
  useAutoDiscovery: () => null,
  useAuthRequest: () => [null, null, jest.fn()],
}));
jest.mock("expo-web-browser", () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const IOS_ID = "123-ios.apps.googleusercontent.com";
const ANDROID_ID = "123-android.apps.googleusercontent.com";

describe("Google native redirect", () => {
  beforeAll(() => {
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = IOS_ID;
    process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID = ANDROID_ID;
  });

  const build = () =>
    appConfig({ config: { scheme: "pocketcfo" } } as Parameters<typeof appConfig>[0]);

  it("registers each platform's reversed client ID, keeping the app scheme", () => {
    const config = build();
    expect(config.scheme).toBe("pocketcfo");
    expect(config.ios?.scheme).toEqual(["com.googleusercontent.apps.123-ios"]);
    expect(config.android?.scheme).toEqual(["com.googleusercontent.apps.123-android"]);
  });

  it("redirects to a scheme the build registers", async () => {
    // Imported late: it reads the client ID when the module loads.
    const { GoogleSignInButton } = jest.requireActual<typeof import("./google")>("./google");
    await render(<GoogleSignInButton onIdToken={jest.fn()} onError={jest.fn()} />);

    const { native } = jest.mocked(AuthSession.makeRedirectUri).mock.calls[0][0] ?? {};
    // Jest runs as iOS.
    expect(native?.split(":")[0]).toBe((build().ios?.scheme as string[])[0]);
  });

  it("keeps the router away from the callback, and leaves other links alone", () => {
    const callback = "com.googleusercontent.apps.123-ios:/oauthredirect?code=abc";
    expect(redirectSystemPath({ path: callback, initial: false })).toBe("");
    expect(redirectSystemPath({ path: callback, initial: true })).toBe("/");
    expect(redirectSystemPath({ path: "pocketcfo://accounts", initial: false })).toBe(
      "pocketcfo://accounts",
    );
  });
});
