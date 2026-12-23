import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import LanguageScreen from "@/app/language";
import { setAppLanguage } from "@/i18n";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() } }));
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

beforeEach(() => jest.clearAllMocks());

describe("Language screen", () => {
  it("lists the languages and marks the current one", async () => {
    await render(<LanguageScreen />);

    expect(screen.getByRole("radio", { name: /languages\.en/, selected: true })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "languages.es", selected: false })).toBeTruthy();
  });

  it("switches language and goes back to settings when one is picked", async () => {
    await render(<LanguageScreen />);

    await fireEvent.press(screen.getByRole("radio", { name: "languages.es" }));

    expect(setAppLanguage).toHaveBeenCalledWith("es");
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("goes back without changing anything from the back button", async () => {
    await render(<LanguageScreen />);

    await fireEvent.press(screen.getByRole("button", { name: "common.back" }));

    expect(router.back).toHaveBeenCalledTimes(1);
    expect(setAppLanguage).not.toHaveBeenCalled();
  });
});
