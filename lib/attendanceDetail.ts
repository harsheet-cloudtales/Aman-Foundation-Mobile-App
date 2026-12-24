// Web-parity attendance detail/list helpers. Mirrors
// aman_foundation/src/app/hr/attendance/page.js and
// aman_foundation/src/app/hr/attendance/[userId]/page.js.

import {
  computeAttendanceMetrics,
  type AttendanceMetrics,
} from "./attendance";
import {
  getDateKeysInRange,
  parseDateOnly,
  parseLegacyLeaveRange,
} from "./leavePolicy";
import type {
  AttendanceHoliday,
  AttendanceLeave,
  AttendanceLogRecord,
} from "./services/attendance";
import { formatWorkHours } from "./time";

export const MONTH_NAMES = [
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

export const WEEKDAY_LABELS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export type AttendanceDayStatus =
  | "logged"
  | "calculating"
  | "holiday"
  | "leave"
  | "absent";

export interface ProcessedAttendanceDay extends AttendanceLogRecord {
  status: AttendanceDayStatus;
  metrics: AttendanceMetrics | null;
  taskDetails: NonNullable<AttendanceLogRecord["taskDetails"]>;
}

export interface AttendanceMonthAnalytics {
  totalDays: number;
  loggedDays: number;
  absentDays: number;
  leaveDays: number;
  holidayDays: number;
  weeklyOffDays: number;
  tasksCompleted: number;
  tasksTotal: number;
  extraSeconds: number;
  extraHours: string;
  attendancePercentage: number;
  averageCheckInTime: string;
  averageCheckOutTime: string;
}

export interface AttendanceCalendarDay {
  day: number;
  dateKey: string;
  date: Date;
  isToday: boolean;
  isWeekend: boolean;
  holiday: AttendanceHoliday | null;
  leave: AttendanceLeave | null;
  dayData: ProcessedAttendanceDay | null;
}

export interface AttendanceListFilters {
  search?: string;
  from?: string;
  to?: string;
  sortKey?: "employee" | "status" | "hours" | "login";
  sortDir?: "asc" | "desc";
}

export function toLocalDateKey(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function getLogDateKey(log: AttendanceLogRecord): string {
  if (log.logdate) return log.logdate;
  if (!log.createdAt) return "";
  const date = new Date(log.createdAt);
  if (Number.isNaN(date.getTime())) return "";
  return toLocalDateKey(date);
}

export function deriveAttendanceStatus(
  workstatus?: string | null,
): AttendanceDayStatus {
  const value = String(workstatus || "").toLowerCase();
  if (value.includes("log") || value.includes("work") || value.includes("check")) {
    return "logged";
  }
  if (value.includes("calc")) return "calculating";
  if (value.includes("hol")) return "holiday";
  if (value.includes("leav")) return "leave";
  return "absent";
}

export function buildProcessedAttendance(
  logs: AttendanceLogRecord[],
): Record<string, ProcessedAttendanceDay> {
  const processed: Record<string, ProcessedAttendanceDay> = {};
  for (const item of logs) {
    const dateKey = getLogDateKey(item);
    if (!dateKey) continue;
    processed[dateKey] = {
      ...item,
      status: deriveAttendanceStatus(item.workstatus),
      metrics: computeAttendanceMetrics(item),
      taskDetails: item.taskDetails || [],
    };
  }
  return processed;
}

export function buildLeaveByDate(
  leaves: AttendanceLeave[],
): Record<string, AttendanceLeave> {
  const map: Record<string, AttendanceLeave> = {};
  for (const leave of leaves) {
    const start = parseDateOnly(leave.startDate);
    const end = parseDateOnly(leave.endDate) || start;
    let keys = start && end ? getDateKeysInRange(start, end) : [];
    if (!keys.length) {
      const legacy = parseLegacyLeaveRange(leave.dates);
      keys = getDateKeysInRange(legacy.startDate, legacy.endDate);
    }
    for (const key of keys) {
      if (!map[key]) map[key] = leave;
    }
  }
  return map;
}

export function buildHolidayByDate(
  holidays: AttendanceHoliday[],
): Record<string, AttendanceHoliday> {
  const map: Record<string, AttendanceHoliday> = {};
  for (const holiday of holidays) {
    if (holiday.dateKey) map[holiday.dateKey] = holiday;
  }
  return map;
}

export function findDayData(
  processedData: Record<string, ProcessedAttendanceDay>,
  date: Date,
): ProcessedAttendanceDay | null {
  const key1 = toLocalDateKey(date);
  const key2 = `${date.getMonth() + 1}/${date.getDate()}/${date.getFullYear()}`;
  const key3 = date.toLocaleDateString("en-US");
  return processedData[key1] || processedData[key2] || processedData[key3] || null;
}

export function enumerateMonthDays(year: number, monthIndex: number): Date[] {
  const days: Date[] = [];
  const count = new Date(year, monthIndex + 1, 0).getDate();
  for (let day = 1; day <= count; day += 1) {
    days.push(new Date(year, monthIndex, day));
  }
  return days;
}

function parseClockMinutes(timeStr?: string | null): number | null {
  if (!timeStr || timeStr === "N/A" || !timeStr.includes(":")) return null;
  try {
    const [time, modifierRaw] = timeStr.trim().split(/\s+/);
    let [hours, minutes] = time.split(":").map((v) => parseInt(v, 10));
    if (Number.isNaN(hours) || Number.isNaN(minutes)) return null;
    if (hours === 12) hours = 0;
    if ((modifierRaw || "").toUpperCase() === "PM") hours += 12;
    return hours * 60 + minutes;
  } catch {
    return null;
  }
}

function formatAverageTime(total: number, count: number): string {
  if (count === 0) return "N/A";
  const avg = Math.round(total / count);
  let hours = Math.floor(avg / 60);
  const minutes = avg % 60;
  let modifier = "AM";
  if (hours >= 12) {
    modifier = "PM";
    if (hours > 12) hours -= 12;
  }
  if (hours === 0) hours = 12;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")} ${modifier}`;
}

export function computeMonthAnalytics({
  processedData,
  currentDate,
  leaveByDate,
  holidayByDate,
}: {
  processedData: Record<string, ProcessedAttendanceDay>;
  currentDate: Date;
  leaveByDate: Record<string, AttendanceLeave>;
  holidayByDate: Record<string, AttendanceHoliday>;
}): AttendanceMonthAnalytics {
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const todayKey = toLocalDateKey(new Date());
  const days = enumerateMonthDays(year, month);

  let loggedDays = 0;
  let absentDays = 0;
  let leaveDays = 0;
  let holidayDays = 0;
  let weeklyOffDays = 0;
  let totalInMins = 0;
  let inCount = 0;
  let totalOutMins = 0;
  let outCount = 0;
  let tasksCompleted = 0;
  let tasksTotal = 0;
  let extraSeconds = 0;

  for (const dateObj of days) {
    const dateKey = toLocalDateKey(dateObj);
    const dayData = findDayData(processedData, dateObj);

    if (dayData) {
      if (dayData.status === "logged") loggedDays += 1;
      else if (dayData.status === "leave") leaveDays += 1;
      else if (dayData.status === "holiday") holidayDays += 1;
      else absentDays += 1;

      if (Array.isArray(dayData.taskDetails)) {
        tasksTotal += dayData.taskDetails.length;
        tasksCompleted += dayData.taskDetails.filter((task) => task.completed).length;
      }

      extraSeconds += dayData.metrics?.extraSeconds || 0;

      const inMins = parseClockMinutes(dayData.intimelog);
      if (inMins !== null) {
        totalInMins += inMins;
        inCount += 1;
      }
      const outMins = parseClockMinutes(dayData.outtimelog);
      if (outMins !== null) {
        totalOutMins += outMins;
        outCount += 1;
      }
    } else {
      const isWeekend = dateObj.getDay() === 0;
      const holiday = holidayByDate[dateKey];
      const leave = leaveByDate[dateKey];
      if (holiday) {
        holidayDays += 1;
      } else if (isWeekend) {
        weeklyOffDays += 1;
      } else if (leave) {
        leaveDays += 1;
      } else if (dateKey <= todayKey) {
        absentDays += 1;
      }
    }
  }

  const denominator = days.length - holidayDays - weeklyOffDays - leaveDays;
  const attendancePercentage =
    denominator > 0 ? Math.round((loggedDays / denominator) * 100) : 0;

  return {
    totalDays: days.length,
    loggedDays,
    absentDays,
    leaveDays,
    holidayDays,
    weeklyOffDays,
    tasksCompleted,
    tasksTotal,
    extraSeconds,
    extraHours: formatWorkHours(extraSeconds),
    attendancePercentage: Math.min(100, attendancePercentage),
    averageCheckInTime: formatAverageTime(totalInMins, inCount),
    averageCheckOutTime: formatAverageTime(totalOutMins, outCount),
  };
}

export function buildCalendarDays({
  currentDate,
  processedData,
  leaveByDate,
  holidayByDate,
}: {
  currentDate: Date;
  processedData: Record<string, ProcessedAttendanceDay>;
  leaveByDate: Record<string, AttendanceLeave>;
  holidayByDate: Record<string, AttendanceHoliday>;
}): AttendanceCalendarDay[] {
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const todayKey = toLocalDateKey(new Date());

  return enumerateMonthDays(year, month).map((date) => {
    const dateKey = toLocalDateKey(date);
    return {
      day: date.getDate(),
      dateKey,
      date,
      isToday: dateKey === todayKey,
      isWeekend: date.getDay() === 0,
      holiday: holidayByDate[dateKey] || null,
      leave: leaveByDate[dateKey] || null,
      dayData: findDayData(processedData, date),
    };
  });
}

export function formatLeaveDateOnly(value?: string | null): string {
  if (!value) return "";
  const parsed = parseDateOnly(value);
  if (!parsed) return String(value);
  const [year, month, day] = parsed.toISOString().slice(0, 10).split("-");
  return `${day}-${month}-${year}`;
}

// ============================================
// LIST PAGE HELPERS
// ============================================

export function logRecency(
  log?: AttendanceLogRecord | null,
): [string, number] {
  return [
    log?.logdate || "",
    new Date(log?.checkInAt || log?.createdAt || 0).getTime(),
  ];
}

export function isNewerLog(
  candidate?: AttendanceLogRecord | null,
  current?: AttendanceLogRecord | null,
): boolean {
  const [candidateDate, candidateTime] = logRecency(candidate);
  const [currentDate, currentTime] = logRecency(current);
  if (candidateDate !== currentDate) return candidateDate > currentDate;
  return candidateTime > currentTime;
}

function listDayKey(log: AttendanceLogRecord): string {
  if (log.logdate) return log.logdate;
  if (log.createdAt) {
    const date = new Date(log.createdAt);
    if (!Number.isNaN(date.getTime())) {
      return date.toISOString().slice(0, 10);
    }
  }
  return "";
}

export function filterAndSortAttendanceLogs(
  logs: AttendanceLogRecord[],
  {
    search = "",
    from = "",
    to = "",
    sortKey = "login",
    sortDir = "desc",
  }: AttendanceListFilters = {},
): AttendanceLogRecord[] {
  const map = new Map<string, AttendanceLogRecord>();
  logs.forEach((log) => {
    const key = log.userId || log.email || log.id;
    const existing = map.get(key);
    if (!existing || isNewerLog(log, existing)) {
      map.set(key, log);
    }
  });

  const term = search.trim().toLowerCase();
  const filtered = Array.from(map.values()).filter((log) => {
    const name = log.user?.name || log.email || "";
    if (term && !name.toLowerCase().includes(term)) return false;
    const key = listDayKey(log);
    if (from && key < from) return false;
    if (to && key > to) return false;
    return true;
  });

  return filtered.sort((a, b) => {
    let aValue: string | number;
    let bValue: string | number;
    switch (sortKey) {
      case "employee":
        aValue = (a.user?.name || a.email || "").toLowerCase();
        bValue = (b.user?.name || b.email || "").toLowerCase();
        break;
      case "status":
        aValue = (a.workstatus || "").toLowerCase();
        bValue = (b.workstatus || "").toLowerCase();
        break;
      case "hours":
        aValue = computeAttendanceMetrics(a)?.workSeconds || 0;
        bValue = computeAttendanceMetrics(b)?.workSeconds || 0;
        break;
      case "login":
      default: {
        aValue = new Date(a.checkInAt || a.createdAt || 0).getTime();
        bValue = new Date(b.checkInAt || b.createdAt || 0).getTime();
        const [aDate, aTime] = logRecency(a);
        const [bDate, bTime] = logRecency(b);
        if (aDate !== bDate) {
          aValue = aDate;
          bValue = bDate;
        } else if (aTime !== bTime) {
          aValue = aTime;
          bValue = bTime;
        }
        break;
      }
    }

    const comparison =
      typeof aValue === "number" && typeof bValue === "number"
        ? aValue - bValue
        : String(aValue).localeCompare(String(bValue), undefined, {
            sensitivity: "base",
          });
    return sortDir === "asc" ? comparison : -comparison;
  });
}

export function attendanceStatusTone(
  status?: string | null,
): "green" | "red" | "blue" {
  const value = String(status || "").toLowerCase();
  if (value === "no data" || value === "absent") return "red";
  if (
    value.includes("logged in") ||
    value.includes("working") ||
    value.includes("check")
  ) {
    return "blue";
  }
  return "green";
}
