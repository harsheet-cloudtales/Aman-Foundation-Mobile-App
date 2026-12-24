// PDF export for fellow surveys, mirroring the web app's lib/surveyExport.js
// (same titles, fellow/date header and question/answer table). Uses expo-print
// to generate the PDF and expo-sharing to present the share/save sheet.

import { File, Paths } from "expo-file-system";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import { ENGAGEMENT_SURVEY_TEMPLATE } from "./data/engagementSurveyTemplate";
import { POST_FELLOWSHIP_SURVEY_TEMPLATE } from "./data/postFellowshipSurveyTemplate";
import { formatDate } from "./format";
import { buildResponseSections } from "./surveyTemplates";

function safeFileName(value: unknown): string {
  return String(value || "fellow")
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[^a-zA-Z0-9_-]/g, "");
}

function toIsoDate(value: unknown): string {
  return new Date(value as string | number | Date).toISOString().split("T")[0];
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

function buildSurveyHtml({
  survey,
  fellowName,
  template,
  documentTitle,
}: {
  survey: any;
  fellowName?: string | null;
  template: any;
  documentTitle: string;
}): string {
  const sections = buildResponseSections(template, survey?.responses || {});
  const rows: string[] = [];

  sections.forEach((section: any) => {
    rows.push(
      `<tr><td colspan="2" class="section">${escapeHtml(section.title)}</td></tr>`,
    );
    section.rows.forEach((row: any) => {
      const label =
        Array.isArray(row.description) && row.description.length > 0
          ? `${row.label}\n${row.description.join("\n")}`
          : row.label;
      rows.push(
        `<tr><td class="question">${escapeHtml(label)}</td><td>${escapeHtml(row.value)}</td></tr>`,
      );
    });
  });

  if (rows.length === 0) {
    rows.push('<tr><td colspan="2">No responses were recorded for this survey.</td></tr>');
  }

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  body { font-family: -apple-system, Roboto, Arial, sans-serif; color: #0f172a; margin: 24px; }
  h1 { font-size: 18px; margin: 0 0 10px; }
  .meta { font-size: 11px; margin: 0 0 4px; color: #334155; }
  table { width: 100%; border-collapse: collapse; margin-top: 14px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; font-size: 10.5px; vertical-align: top; text-align: left; }
  th { background: #0d9488; color: #ffffff; }
  .section { background: #e2e8f0; font-weight: 700; color: #0f172a; }
  .question { width: 52%; }
</style>
</head>
<body>
  <h1>${escapeHtml(documentTitle)}</h1>
  <p class="meta">Fellow: ${escapeHtml(fellowName || "—")}</p>
  <p class="meta">Submitted on: ${escapeHtml(formatDate(survey?.surveyDate))}</p>
  <table>
    <thead><tr><th>Question</th><th>Answer</th></tr></thead>
    <tbody>${rows.join("")}</tbody>
  </table>
</body>
</html>`;
}

async function exportSurveyPdf({
  survey,
  fellowName,
  template,
  filePrefix,
  documentTitle,
}: {
  survey: any;
  fellowName?: string | null;
  template: any;
  filePrefix: string;
  documentTitle: string;
}) {
  const html = buildSurveyHtml({ survey, fellowName, template, documentTitle });
  const filename = `${filePrefix}_${safeFileName(fellowName)}_${toIsoDate(
    survey?.surveyDate || new Date(),
  )}.pdf`;
  const { uri } = await Print.printToFileAsync({ html });
  let shareUri = uri;
  if (Platform.OS !== "web") {
    try {
      const source = new File(uri);
      const destination = new File(Paths.cache, filename);
      if (destination.exists) destination.delete();
      source.copy(destination);
      shareUri = destination.uri;
    } catch {
      // Fall back to the print URI if renaming is unsupported.
    }
  }
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(shareUri, {
      mimeType: "application/pdf",
      dialogTitle: filename,
      UTI: "com.adobe.pdf",
    });
  } else {
    await Print.printAsync({ html });
  }
}

export async function exportEngagementSurveyPdf(
  survey: any,
  fellowName?: string | null,
  template?: any,
) {
  await exportSurveyPdf({
    survey,
    fellowName,
    template: template || ENGAGEMENT_SURVEY_TEMPLATE,
    filePrefix: "engagement_survey",
    documentTitle: "Engagement Survey",
  });
}

export async function exportPostFellowshipSurveyPdf(
  survey: any,
  fellowName?: string | null,
  template?: any,
) {
  await exportSurveyPdf({
    survey,
    fellowName,
    template: template || POST_FELLOWSHIP_SURVEY_TEMPLATE,
    filePrefix: "post_fellowship_survey",
    documentTitle: "Post Fellowship Survey",
  });
}
