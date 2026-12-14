import { Directory, File } from "expo-file-system";

import { deleteExportFiles } from "./export-files";

jest.mock("expo-file-system", () => {
  class MockFile {
    static deleted: string[] = [];
    static failing = new Set<string>();
    name: string;
    constructor(fileName: string) {
      this.name = fileName;
    }
    delete() {
      if (MockFile.failing.has(this.name)) throw new Error("locked");
      MockFile.deleted.push(this.name);
    }
  }
  class MockDirectory {
    static entries: unknown[] = [];
    static unreadable = false;
    list() {
      if (MockDirectory.unreadable) throw new Error("cannot list");
      return MockDirectory.entries;
    }
  }
  return { File: MockFile, Directory: MockDirectory, Paths: { cache: "file:///cache/" } };
});

type MockedFile = typeof File & { deleted: string[]; failing: Set<string> };
type MockedDirectory = typeof Directory & { entries: unknown[]; unreadable: boolean };
const Files = File as MockedFile;
const Dir = Directory as MockedDirectory;

const file = (name: string) => new File(name as never);

describe("deleteExportFiles", () => {
  beforeEach(() => {
    Files.deleted = [];
    Files.failing.clear();
    Dir.unreadable = false;
    Dir.entries = [];
  });

  it("deletes exported CSV and PDF files and nothing else in the cache", () => {
    Dir.entries = [
      file("pocket-cfo-2026-12-13.csv"),
      file("pocket-cfo-2026-12-12.pdf"),
      file("pocket-cfo-notes.txt"),
      file("image-cache.png"),
      file("other-2026-12-13.csv"),
      new Directory("pocket-cfo-folder.csv" as never),
    ];

    deleteExportFiles();

    expect(Files.deleted).toEqual(["pocket-cfo-2026-12-13.csv", "pocket-cfo-2026-12-12.pdf"]);
  });

  it("keeps removing the rest when one file cannot be deleted", () => {
    Files.failing.add("pocket-cfo-2026-12-13.csv");
    Dir.entries = [file("pocket-cfo-2026-12-13.csv"), file("pocket-cfo-2026-12-12.pdf")];

    expect(() => deleteExportFiles()).not.toThrow();
    expect(Files.deleted).toEqual(["pocket-cfo-2026-12-12.pdf"]);
  });

  it("does not throw when the cache directory cannot be read", () => {
    Dir.unreadable = true;
    expect(() => deleteExportFiles()).not.toThrow();
  });
});
