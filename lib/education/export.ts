// Client-side XLSX export matching the web app's `xlsx` exports.
// The workbook shape, sheet names, filenames and column keys are supplied by
// the caller so list + learning-level exports stay identical to web.

import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";

const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const XLSX_UTI = "org.openxmlformats.spreadsheetml.sheet";

// Use a static require so Metro includes `xlsx` in the main bundle. Dynamic
// `import("xlsx")` goes through Metro's asyncRequire, which fails at runtime
// with "Requiring unknown module" / `importedAll` errors on React Native.
let cachedXlsx: any = null;
function getXlsx(): any {
  if (!cachedXlsx) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("xlsx");
    cachedXlsx = mod?.default || mod;
  }
  return cachedXlsx;
}

async function saveWorkbook(
  XLSX: any,
  workbook: any,
  filename: string,
): Promise<{ uri?: string; shared: boolean }> {
  if (Platform.OS === "web") {
    XLSX.writeFile(workbook, filename);
    return { shared: true };
  }

  const base64 = XLSX.write(workbook, {
    type: "base64",
    bookType: "xlsx",
  }) as string;

  // SDK 54's current File API resolves through Metro on Android/iOS (the
  // legacy subpath is not exported by the installed expo-file-system package).
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.write(base64, { encoding: "base64" });
  const uri = file.uri;

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: XLSX_MIME,
      UTI: XLSX_UTI,
      dialogTitle: filename,
    });
    return { uri, shared: true };
  }

  return { uri, shared: false };
}

export async function exportRowsToXlsx({
  rows,
  sheetName,
  filename,
}: {
  rows: Record<string, string | number>[];
  sheetName: string;
  filename: string;
}): Promise<{ uri?: string; shared: boolean }> {
  const XLSX = getXlsx();

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

  return saveWorkbook(XLSX, workbook, filename);
}

/**
 * Array-of-arrays variant used by the web StudentDataView sheets, which need
 * merged title/subject/phase header rows and per-column widths.
 */
export async function exportAoaToXlsx({
  rows,
  sheetName,
  filename,
  merges,
  cols,
}: {
  rows: unknown[][];
  sheetName: string;
  filename: string;
  merges?: unknown[];
  cols?: unknown[];
}): Promise<{ uri?: string; shared: boolean }> {
  const XLSX = getXlsx();

  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  if (merges?.length) worksheet["!merges"] = merges;
  if (cols?.length) worksheet["!cols"] = cols;
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

  return saveWorkbook(XLSX, workbook, filename);
}
