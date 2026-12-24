import { File, Paths } from "expo-file-system";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import {
  buildAssessmentCsv,
  buildRecommendations,
  buildSummaryGroups,
  formatDisplayDate,
} from "./presentation";

function villageSlug(data: Record<string, any>) {
  return (
    String(data.villageName || "village")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || "village"
  );
}

export async function exportAssessmentCsv(
  data: Record<string, any>,
): Promise<void> {
  const csv = buildAssessmentCsv(data);
  const filename = `aman_foundation_assessment_${villageSlug(data)}.csv`;

  if (Platform.OS === "web") {
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
    return;
  }

  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.write(csv);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      mimeType: "text/csv",
      UTI: "public.comma-separated-values-text",
      dialogTitle: filename,
    });
  }
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/\n/g, "<br/>");
}

function buildAssessmentHtml(data: Record<string, any>): string {
  const recommendations = buildRecommendations(data);
  const groups = buildSummaryGroups(data);

  const recItems = recommendations
    .map((item) => `<li>${escapeHtml(item)}</li>`)
    .join("");

  const sections = groups
    .map((group) => {
      const rows = group.rows
        .map(
          ([label, value]) =>
            `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value || "—")}</td></tr>`,
        )
        .join("");
      return `<h2>${escapeHtml(group.title)}</h2><table>${rows}</table>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  body { font-family: -apple-system, Roboto, Arial, sans-serif; color: #191c1d; margin: 24px; }
  .eyebrow { font-size: 10px; text-transform: uppercase; letter-spacing: 1px; color: #006857; font-weight: 700; }
  h1 { font-size: 20px; margin: 4px 0; }
  .meta { font-size: 11px; color: #3d4945; margin: 2px 0; }
  h2 { font-size: 13px; margin: 18px 0 6px; color: #006857; text-transform: uppercase; letter-spacing: 0.6px; }
  .recs { border: 1px solid #b8e0d6; background: #f2faf7; padding: 10px 12px; border-radius: 8px; font-size: 11px; line-height: 1.5; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; font-size: 10.5px; vertical-align: top; text-align: left; }
  th { width: 42%; background: #f3f4f5; font-weight: 600; }
</style>
</head>
<body>
  <p class="eyebrow">Aman Foundation • Village Assessment</p>
  <h1>${escapeHtml(data.villageName || "Not Specified")}</h1>
  <p class="meta">${escapeHtml(data.locationDetails || "Not Specified")}</p>
  <p class="meta">Visit Date: ${escapeHtml(formatDisplayDate(data.visitDate))} · Surveyor: ${escapeHtml(data.surveyorName || "—")}</p>
  <div class="recs">
    <strong>Intervention Recommendations (Aman Foundation)</strong>
    <ul>${recItems}</ul>
  </div>
  ${sections}
</body>
</html>`;
}

export async function exportAssessmentPdf(
  data: Record<string, any>,
): Promise<void> {
  const html = buildAssessmentHtml(data);
  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: "application/pdf",
      UTI: "com.adobe.pdf",
      dialogTitle: `Village Assessment — ${data.villageName || "Village"}`,
    });
  } else {
    await Print.printAsync({ html });
  }
}
