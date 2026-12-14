import * as SecureStore from "expo-secure-store";

import { clearCachedProfile, readCachedProfile, writeCachedProfile } from "./profile-cache";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

const user = {
  id: "u1",
  email: "a@example.com",
  displayName: "Ada",
  currency: "USD" as const,
  locale: "en" as const,
  onboardingCompleted: true,
};

describe("profile cache", () => {
  beforeEach(() => jest.clearAllMocks());

  it("reads back what was written", async () => {
    await writeCachedProfile(user);
    const [key, value] = jest.mocked(SecureStore.setItemAsync).mock.calls[0];
    jest.mocked(SecureStore.getItemAsync).mockResolvedValueOnce(value);

    expect(await readCachedProfile()).toEqual(user);
    expect(key).toMatch(/^[A-Za-z0-9._-]+$/);
  });

  it("returns null when nothing is saved", async () => {
    jest.mocked(SecureStore.getItemAsync).mockResolvedValueOnce(null);
    expect(await readCachedProfile()).toBeNull();
  });

  it.each(["not json", JSON.stringify({ id: "u1" }), JSON.stringify({ ...user, currency: "XXX" })])(
    "ignores saved data that is not a valid profile: %s",
    async (stored) => {
      jest.mocked(SecureStore.getItemAsync).mockResolvedValueOnce(stored);
      expect(await readCachedProfile()).toBeNull();
    },
  );

  it("deletes the saved profile", async () => {
    await clearCachedProfile();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledTimes(1);
  });
});
