import * as SecureStore from "expo-secure-store";

import { queryPersister } from "./query-persister";

jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn() }));
jest.mock("expo-crypto", () => ({ getRandomBytes: () => new Uint8Array(16) }));
jest.mock("react-native-mmkv", () => ({ createMMKV: () => ({ remove: jest.fn() }) }));

describe("native query persister", () => {
  it("recovers after SecureStore fails once", async () => {
    jest
      .mocked(SecureStore.getItemAsync)
      .mockRejectedValueOnce(new Error("keychain unavailable"))
      .mockResolvedValue("existing-key");

    await expect(queryPersister.removeClient()).rejects.toThrow("keychain unavailable");
    await expect(queryPersister.removeClient()).resolves.toBeUndefined();
  });
});
