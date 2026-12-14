import { clearUserData } from "./query-client";
import { deleteExportFiles } from "./export-files";
import { clearCachedProfile } from "./profile-cache";
import { queryPersister } from "./query-persister";

jest.mock("expo-network", () => ({
  addNetworkStateListener: jest.fn(() => ({ remove: jest.fn() })),
  getNetworkStateAsync: jest.fn(async () => ({ isConnected: true })),
}));
jest.mock("./export-files", () => ({ deleteExportFiles: jest.fn() }));
jest.mock("./profile-cache", () => ({ clearCachedProfile: jest.fn(async () => undefined) }));
jest.mock("./query-persister", () => ({
  queryPersister: { removeClient: jest.fn(async () => undefined) },
}));

describe("clearUserData", () => {
  it("deletes exported files along with the cached queries", async () => {
    await clearUserData();

    expect(deleteExportFiles).toHaveBeenCalledTimes(1);
    expect(queryPersister.removeClient).toHaveBeenCalledTimes(1);
  });

  it("removes the saved profile, and still wipes the cache if that fails", async () => {
    jest.mocked(clearCachedProfile).mockRejectedValueOnce(new Error("keychain locked"));
    jest.mocked(queryPersister.removeClient).mockClear();

    await expect(clearUserData()).rejects.toThrow("keychain locked");

    expect(queryPersister.removeClient).toHaveBeenCalledTimes(1);
  });
});
