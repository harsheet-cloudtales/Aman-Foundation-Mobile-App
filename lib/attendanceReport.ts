// Attendance CSV/PDF export builders mirrored from
// aman_foundation/src/app/hr/attendance/[userId]/page.js.

import { File, Paths } from "expo-file-system";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import { SHIFT_LABEL } from "./attendance";
import {
  MONTH_NAMES,
  computeMonthAnalytics,
  enumerateMonthDays,
  findDayData,
  toLocalDateKey,
  type AttendanceCalendarDay,
  type AttendanceMonthAnalytics,
  type ProcessedAttendanceDay,
} from "./attendanceDetail";
import type {
  AttendanceHoliday,
  AttendanceLeave,
} from "./services/attendance";

const CSV_COLUMNS = [
  "Date",
  "Status",
  "Login Time",
  "Logout Time",
  "Work Hours",
  "Early In",
  "Late In",
  "Early Out",
  "Late Out",
  "Extra Hours",
  "Tasks",
];

export interface AttendanceReportDay {
  dateKey: string;
  hasLog: boolean;
  status: string;
  login: string;
  logout: string;
  workHours: string;
  earlyIn: string;
  lateIn: string;
  earlyOut: string;
  lateOut: string;
  extra: string;
  autoClosed: boolean;
  tasks: string[];
}

export interface AttendanceReportInput {
  year: number;
  monthIndex: number;
  processedData: Record<string, ProcessedAttendanceDay>;
  leaveByDate: Record<string, AttendanceLeave>;
  holidayByDate: Record<string, AttendanceHoliday>;
}

function missingDayStatus(
  day: AttendanceCalendarDay,
): string {
  if (day.holiday) return `Holiday: ${day.holiday.name || "Holiday"}`;
  if (day.isWeekend) return "Weekly Off";
  if (day.leave) return `Leave: ${day.leave.type || "Leave"}`;
  return "No Data";
}

export function buildAttendanceReportDays({
  year,
  monthIndex,
  processedData,
  leaveByDate,
  holidayByDate,
}: AttendanceReportInput): AttendanceReportDay[] {
  return enumerateMonthDays(year, monthIndex).map((date) => {
    const dateKey = toLocalDateKey(date);
    const data = findDayData(processedData, date);
    if (data) {
      const metrics = data.metrics;
      const tasks = Array.isArray(data.taskDetails)
        ? data.taskDetails
            .map((task) => task.text || "")
            .filter(Boolean)
        : [];
      return {
        dateKey,
        hasLog: true,
        status: data.status,
        login: data.intimelog || "N/A",
        logout: data.outtimelog || "N/A",
        workHours: metrics?.autoClosed
          ? "Auto checkout"
          : data.workhours || "N/A",
        earlyIn: metrics?.earlyHours || "0h 0m",
        lateIn: metrics?.lateInHours || "0h 0m",
        earlyOut: metrics?.earlyOutHours || "0h 0m",
        lateOut: metrics?.lateHours || "0h 0m",
        extra: metrics?.autoClosed
          ? "Auto checkout"
          : metrics?.extraHours || "0h 0m",
        autoClosed: Boolean(metrics?.autoClosed),
        tasks,
      };
    }

    return {
      dateKey,
      hasLog: false,
      status: missingDayStatus({
        day: date.getDate(),
        dateKey,
        date,
        isToday: false,
        isWeekend: date.getDay() === 0,
        holiday: holidayByDate[dateKey] || null,
        leave: leaveByDate[dateKey] || null,
        dayData: null,
      }),
      login: "N/A",
      logout: "N/A",
      workHours: "N/A",
      earlyIn: "N/A",
      lateIn: "N/A",
      earlyOut: "N/A",
      lateOut: "N/A",
      extra: "N/A",
      autoClosed: false,
      tasks: [],
    };
  });
}

export function buildAttendanceCsv(input: AttendanceReportInput): string {
  const days = buildAttendanceReportDays(input);
  const rows: string[][] = [CSV_COLUMNS];

  for (const day of days) {
    if (day.hasLog) {
      const tasks = day.tasks.join("; ");
      rows.push([
        day.dateKey,
        day.status,
        day.login,
        day.logout,
        day.workHours,
        day.earlyIn,
        day.lateIn,
        day.earlyOut,
        day.lateOut,
        day.autoClosed ? "Not counted (auto checkout)" : day.extra,
        `"${tasks.replace(/"/g, '""')}"`,
      ]);
    } else {
      rows.push([
        day.dateKey,
        day.status,
        "N/A",
        "N/A",
        "N/A",
        "N/A",
        "N/A",
        "N/A",
        "N/A",
        "N/A",
        "",
      ]);
    }
  }

  return rows.map((row) => row.join(",")).join("\n");
}

export function buildAttendancePdfTableRows(
  input: AttendanceReportInput,
): string[][] {
  return buildAttendanceReportDays(input).map((day) => {
    if (!day.hasLog) {
      return [
        day.dateKey,
        day.status,
        "N/A",
        "N/A",
        "N/A",
        "N/A",
        "N/A",
        "N/A",
        "N/A",
        "N/A",
        "",
      ];
    }
    const tasks = day.tasks.length
      ? day.tasks.map((task) => `• ${task}`).join("\n")
      : "No tasks";
    return [
      day.dateKey,
      day.status,
      day.login,
      day.logout,
      day.workHours,
      day.earlyIn,
      day.lateIn,
      day.earlyOut,
      day.lateOut,
      day.autoClosed ? "Auto checkout" : day.extra,
      tasks,
    ];
  });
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

export function buildAttendancePdfHtml({
  userName,
  input,
  analytics,
}: {
  userName: string;
  input: AttendanceReportInput;
  analytics: AttendanceMonthAnalytics;
}): string {
  const rangeLabel = `${MONTH_NAMES[input.monthIndex]} ${input.year}`;
  const rows = buildAttendancePdfTableRows(input);
  const bodyRows = rows
    .map(
      (row) =>
        `<tr>${row
          .map((cell) => `<td>${escapeHtml(cell)}</td>`)
          .join("")}</tr>`,
    )
    .join("");

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { margin: 18px; }
  body { font-family: -apple-system, Roboto, Arial, sans-serif; color: #191c1d; margin: 0; }
  h1 { font-size: 16px; margin: 0 0 10px; }
  .summary p { font-size: 11px; margin: 3px 0; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; table-layout: fixed; }
  th, td { border: 1px solid #cbd5e1; padding: 3px 4px; font-size: 7px; vertical-align: top; text-align: left; word-break: break-word; }
  th { background: #16a34a; color: #ffffff; font-weight: 700; }
  th:nth-child(1), td:nth-child(1) { width: 8%; }
  th:nth-child(2), td:nth-child(2) { width: 9%; }
  th:nth-child(3), td:nth-child(3) { width: 8%; }
  th:nth-child(4), td:nth-child(4) { width: 8%; }
  th:nth-child(5), td:nth-child(5) { width: 8%; }
  th:nth-child(6), td:nth-child(6) { width: 7%; }
  th:nth-child(7), td:nth-child(7) { width: 7%; }
  th:nth-child(8), td:nth-child(8) { width: 7%; }
  th:nth-child(9), td:nth-child(9) { width: 7%; }
  th:nth-child(10), td:nth-child(10) { width: 8%; }
  th:nth-child(11), td:nth-child(11) { width: 23%; }
</style>
</head>
<body>
  <h1>Attendance Report - ${escapeHtml(userName)} - ${escapeHtml(rangeLabel)}</h1>
  <div class="summary">
    <p>Total Days: ${analytics.totalDays}</p>
    <p>Days Present: ${analytics.loggedDays}</p>
    <p>Absent Days: ${analytics.absentDays}</p>
    <p>Attendance %: ${analytics.attendancePercentage}%</p>
    <p>Average Check-in: ${escapeHtml(analytics.averageCheckInTime)}</p>
    <p>Average Check-out: ${escapeHtml(analytics.averageCheckOutTime)}</p>
    <p>Extra Hours: ${escapeHtml(analytics.extraHours)} (${escapeHtml(SHIFT_LABEL)})</p>
  </div>
  <table>
    <thead>
      <tr>${CSV_COLUMNS.map((column) => `<th>${escapeHtml(column)}</th>`).join("")}</tr>
    </thead>
    <tbody>${bodyRows}</tbody>
  </table>
</body>
</html>`;
}

function safeFilePart(value?: string | null): string {
  const cleaned = String(value || "employee")
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "_");
  return cleaned || "employee";
}

export function getAttendanceExportFilename(
  userName: string | null | undefined,
  year: number,
  monthIndex: number,
  extension: "csv" | "pdf",
): string {
  return `attendance_${safeFilePart(userName)}_${year}-${monthIndex + 1}.${extension}`;
}

async function saveFileToDevice(
  content: string,
  filename: string,
  mimeType: string,
  UTI: string,
  dialogTitle: string,
): Promise<void> {
  if (Platform.OS === "web") {
    const blob = new Blob([content], { type: mimeType });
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
  file.write(content);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      mimeType,
      UTI,
      dialogTitle,
    });
  }
}

export async function exportAttendanceCsv(
  input: AttendanceReportInput,
  userName: string | null | undefined,
): Promise<void> {
  const csv = buildAttendanceCsv(input);
  const filename = getAttendanceExportFilename(
    userName,
    input.year,
    input.monthIndex,
    "csv",
  );
  await saveFileToDevice(
    csv,
    filename,
    "text/csv;charset=utf-8;",
    "public.comma-separated-values-text",
    filename,
  );
}

export async function exportAttendancePdf({
  userName,
  input,
}: {
  userName: string | null | undefined;
  input: AttendanceReportInput;
}): Promise<void> {
  const analytics = computeMonthAnalytics({
    processedData: input.processedData,
    currentDate: new Date(input.year, input.monthIndex, 1),
    leaveByDate: input.leaveByDate,
    holidayByDate: input.holidayByDate,
  });
  const html = buildAttendancePdfHtml({
    userName: userName || "Employee",
    input,
    analytics,
  });
  const filename = getAttendanceExportFilename(
    userName,
    input.year,
    input.monthIndex,
    "pdf",
  );

  if (Platform.OS === "web") {
    // On web expo-print opens the browser print dialog, where the report can
    // be saved as a PDF with the same layout as the native export.
    await Print.printAsync({ html });
    return;
  }

  const { uri } = await Print.printToFileAsync({ html });
  let shareUri = uri;
  try {
    const source = new File(uri);
    const destination = new File(Paths.cache, filename);
    if (destination.exists) destination.delete();
    source.copy(destination);
    shareUri = destination.uri;
  } catch {
    // Fall back to the generated print URI if copying is unsupported.
  }

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(shareUri, {
      mimeType: "application/pdf",
      UTI: "com.adobe.pdf",
      dialogTitle: filename,
    });
  } else {
    await Print.printAsync({ html });
  }
}
