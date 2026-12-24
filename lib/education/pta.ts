// Shared models and helpers for the PTA & Programs hub and its detail pages
// (aman_foundation/src/app/education/pta/*).

import { dateInput, formatDate } from "@/lib/format";
import { isProgramStaffRole } from "@/lib/roles";

export interface PtaProgramSummary {
  id: string;
  title: string;
  description?: string | null;
  duration?: string | null;
  participantsText?: string | null;
  status?: string | null;
  icon?: string | null;
  iconBg?: string | null;
  createdAt?: string | null;
}

export interface PtaEvent {
  id: string;
  title: string;
  description?: string | null;
  date?: string | null;
  location?: string | null;
  status?: string | null;
  programId?: string | null;
  program?: { id?: string; title?: string | null } | null;
}

export interface PtaLinkedSchool {
  schoolId: string;
  school?: { id?: string; name?: string | null; location?: string | null } | null;
}

export interface PtaLinkedCentre {
  centreId: string;
  centre?: { id?: string; name?: string | null; location?: string | null } | null;
}

export interface PtaProgramDetail extends PtaProgramSummary {
  events?: PtaEvent[];
  schools?: PtaLinkedSchool[];
  afterSchoolCentres?: PtaLinkedCentre[];
}

export interface PtaEventDetail extends PtaEvent {
  createdAt?: string | null;
  program?: {
    id?: string;
    title?: string | null;
    schools?: PtaLinkedSchool[];
  } | null;
}

export interface PtaCalendarCell {
  day: number;
  month: number; // 0-based
  year: number;
  isCurrentMonth: boolean;
}

export const PTA_MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export const PTA_WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export function canManagePtaEvents(roleName?: string | null): boolean {
  const code = String(roleName || "").trim().toUpperCase();
  return code === "ADMIN" || isProgramStaffRole(code);
}

export function pad2(value: number) {
  return String(value).padStart(2, "0");
}

export function parsePtaDate(value?: string | Date | null): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function calendarCellsFor(year: number, month: number): PtaCalendarCell[] {
  const cells: PtaCalendarCell[] = [];
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  for (let i = firstDay - 1; i >= 0; i -= 1) {
    cells.push({
      day: daysInPrevMonth - i,
      month: month === 0 ? 11 : month - 1,
      year: month === 0 ? year - 1 : year,
      isCurrentMonth: false,
    });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({ day, month, year, isCurrentMonth: true });
  }
  const totalCellsNeeded = cells.length <= 35 ? 35 : 42;
  const nextMonthPaddingCount = totalCellsNeeded - cells.length;
  for (let day = 1; day <= nextMonthPaddingCount; day += 1) {
    cells.push({
      day,
      month: month === 11 ? 0 : month + 1,
      year: month === 11 ? year + 1 : year,
      isCurrentMonth: false,
    });
  }
  return cells;
}

export function eventsOnCell(
  events: PtaEvent[],
  cell: { day: number; month: number; year: number },
): PtaEvent[] {
  return events.filter((event) => {
    const date = parsePtaDate(event.date);
    if (!date) return false;
    return (
      date.getDate() === cell.day &&
      date.getMonth() === cell.month &&
      date.getFullYear() === cell.year
    );
  });
}

export function eventsInMonth(
  events: PtaEvent[],
  year: number,
  month: number,
): PtaEvent[] {
  return events
    .filter((event) => {
      const date = parsePtaDate(event.date);
      return Boolean(
        date && date.getMonth() === month && date.getFullYear() === year,
      );
    })
    .sort(
      (a, b) =>
        (parsePtaDate(a.date)?.getTime() || 0) -
        (parsePtaDate(b.date)?.getTime() || 0),
    );
}

export function formatPtaTime(value?: string | Date | null): string {
  const date = parsePtaDate(value);
  if (!date) return "";
  let hour = date.getHours();
  const minute = pad2(date.getMinutes());
  const meridiem = hour >= 12 ? "PM" : "AM";
  hour = hour % 12;
  hour = hour || 12;
  return `${hour}:${minute} ${meridiem}`;
}

export function formatPtaEventListDate(event: PtaEvent): string {
  const date = parsePtaDate(event.date);
  if (!date) return "TBD";
  return `${formatDate(date)} • ${formatPtaTime(date)}`;
}

export function formatPtaDateOnly(value?: string | Date | null): string {
  const date = parsePtaDate(value);
  return date ? formatDate(date) : "TBD";
}

/** HH:MM (24h) from a stored ISO date, in the device's local time. */
export function timeInputFromDate(value?: string | Date | null): string {
  const date = parsePtaDate(value);
  if (!date) return "";
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function normalizePtaTimeInput(value: string): string | null {
  const match = String(value || "").trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return `${pad2(hour)}:${pad2(minute)}`;
}

/**
 * Mirrors the web app's date/time combination:
 * date + time -> local ISO, date alone -> Date(date).toISOString().
 */
export function ptaIsoDateTime(
  dateOnly: string,
  timeValue?: string | null,
): string | undefined {
  if (!dateOnly) return undefined;
  const normalizedTime = timeValue ? normalizePtaTimeInput(timeValue) : null;
  if (normalizedTime) {
    return new Date(`${dateOnly}T${normalizedTime}:00`).toISOString();
  }
  return new Date(dateOnly).toISOString();
}

export function ptaDateInput(value?: string | Date | null): string {
  return value ? dateInput(value) : "";
}

export function statusPillColors(
  scope:
    | "hubProgram"
    | "hubEvent"
    | "programEvent"
    | "detailProgram"
    | "detailEvent",
  status?: string | null,
): { backgroundColor: string; color: string } {
  const value = String(status || "");
  if (scope === "hubProgram") {
    return value === "Active"
      ? { backgroundColor: "#7cf8da", color: "#00201a" }
      : { backgroundColor: "#fc820c", color: "#311300" };
  }
  if (scope === "detailProgram") {
    return value === "Active"
      ? { backgroundColor: "#7cf8da", color: "#00201a" }
      : { backgroundColor: "#edeeef", color: "#3d4945" };
  }
  if (scope === "hubEvent") {
    return value === "Completed"
      ? { backgroundColor: "#edeeef", color: "#3d4945" }
      : { backgroundColor: "#7cf8da", color: "#00201a" };
  }
  if (scope === "programEvent") {
    return value === "Scheduled"
      ? { backgroundColor: "#7cf8da", color: "#00201a" }
      : { backgroundColor: "#edeeef", color: "#3d4945" };
  }
  if (value === "Completed") {
    return { backgroundColor: "#edeeef", color: "#3d4945" };
  }
  if (value === "Cancelled") {
    return { backgroundColor: "#ffdad6", color: "#93000a" };
  }
  return { backgroundColor: "#7cf8da", color: "#00201a" };
}
