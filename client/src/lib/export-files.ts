import { Directory, File, Paths } from "expo-file-system";

/** Exports are written to the cache directory as `pocket-cfo-<date>.csv|pdf`. */
export const EXPORT_FILE_PREFIX = "pocket-cfo-";

const EXPORT_FILE_NAME = new RegExp(`^${EXPORT_FILE_PREFIX}.*\\.(csv|pdf)$`);

/**
 * Deletes every exported CSV and PDF from the cache directory. They hold the
 * user's transactions unencrypted, so none may outlive a session or be kept
 * once a newer export replaces them. Best effort: a file that cannot be removed
 * must not block signing out or exporting, so failures are ignored.
 */
export function deleteExportFiles(): void {
  try {
    for (const entry of new Directory(Paths.cache).list()) {
      if (!(entry instanceof File) || !EXPORT_FILE_NAME.test(entry.name)) continue;
      try {
        entry.delete();
      } catch {
        // Keep going: remove as many of the others as possible.
      }
    }
  } catch {
    // The cache directory could not be listed.
  }
}
