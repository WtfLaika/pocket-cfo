import * as Sharing from "expo-sharing";

import { http } from "@/lib/api";
import { deleteExportFiles } from "@/lib/export-files";

import { exportAndShare } from "./export-file";

const mockCalls: string[] = [];

jest.mock("expo-file-system", () => ({
  Paths: { cache: "file:///cache/" },
  File: class {
    uri = "file:///cache/pocket-cfo.csv";
    create() {
      mockCalls.push("create");
    }
    write() {
      mockCalls.push("write");
    }
  },
}));
jest.mock("expo-sharing", () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => undefined),
}));
jest.mock("@/lib/api", () => ({ http: { raw: jest.fn() } }));
jest.mock("@/lib/export-files", () => ({
  EXPORT_FILE_PREFIX: "pocket-cfo-",
  deleteExportFiles: jest.fn(() => mockCalls.push("delete")),
}));

describe("exportAndShare", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCalls.length = 0;
    jest.mocked(http.raw).mockImplementation(async () => {
      mockCalls.push("download");
      return { arrayBuffer: async () => new ArrayBuffer(4) } as Response;
    });
  });

  it("deletes earlier exports before downloading the next one", async () => {
    await exportAndShare("CSV", "Share");

    expect(mockCalls).toEqual(["delete", "download", "create", "write"]);
    expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
  });

  it("still removes old exports when the download fails", async () => {
    jest.mocked(http.raw).mockRejectedValueOnce(new Error("offline"));

    await expect(exportAndShare("PRINTABLE", "Share")).rejects.toThrow("offline");

    expect(deleteExportFiles).toHaveBeenCalledTimes(1);
    expect(mockCalls).toEqual(["delete"]);
  });
});
