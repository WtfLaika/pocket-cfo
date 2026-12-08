import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

import { http } from "@/lib/api";

export type ExportFormat = "CSV" | "PRINTABLE";

const FORMATS = {
  CSV: {
    path: "/v1/exports/transactions.csv",
    mimeType: "text/csv",
    uti: "public.comma-separated-values-text",
    extension: "csv",
  },
  PRINTABLE: {
    path: "/v1/exports/report.pdf",
    mimeType: "application/pdf",
    uti: "com.adobe.pdf",
    extension: "pdf",
  },
} as const;

/**
 * Downloads the server-generated export (through the authenticated client, so
 * an expired access token is refreshed transparently), stores it in the cache
 * directory and opens the system share sheet.
 * Returns false when sharing is unavailable on this device.
 */
export async function exportAndShare(
  format: ExportFormat,
  dialogTitle: string,
) {
  const spec = FORMATS[format];
  const response = await http.raw(spec.path);
  const bytes = new Uint8Array(await response.arrayBuffer());

  const stamp = new Date().toISOString().slice(0, 10);
  const file = new File(Paths.cache, `pocket-cfo-${stamp}.${spec.extension}`);
  if (file.exists) file.delete();
  file.create();
  file.write(bytes);

  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(file.uri, {
    mimeType: spec.mimeType,
    UTI: spec.uti,
    dialogTitle,
  });
  return true;
}
