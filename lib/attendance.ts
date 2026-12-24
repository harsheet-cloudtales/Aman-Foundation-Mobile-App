// Attendance metrics mirrored from aman_foundation/src/lib/attendanceMetrics.js.

import {
  dateKeyToUTCDate,
  formatWorkHours,
  getISTDateKey,
  istDayStart,
} from "./time";

export const SHIFT_START_MINUTES = 9 * 60;
export const SHIFT_END_MINUTES = 17 * 60;

const formatShiftTime = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const suffix = hours >= 12 ? "PM" : "AM";
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour12}:${String(mins).padStart(2, "0")} ${suffix}`;
};

export const SHIFT_START_LABEL = formatShiftTime(SHIFT_START_MINUTES);
export const SHIFT_END_LABEL = formatShiftTime(SHIFT_END_MINUTES);
export const STANDARD_WORK_SECONDS =
  (SHIFT_END_MINUTES - SHIFT_START_MINUTES) * 60;
export const SHIFT_LABEL = `${SHIFT_START_LABEL} – ${SHIFT_END_LABEL} (Mon–Sat)`;

export interface AttendanceLogLike {
  id?: string;
  logdate?: string | null;
  intimelog?: string | null;
  outtimelog?: string | null;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  workSeconds?: number | null;
  workhours?: string | null;
  workstatus?: string | null;
  createdAt?: string | null;
  [key: string]: unknown;
}

/** Parses a legacy 12-hour time string against an IST calendar date. */
export function parseLegacyTime(
  timeStr?: string | null,
  dateKey?: string | null,
): Date | null {
  if (!timeStr || !dateKey) return null;
  const parts = String(timeStr).trim().split(/\s+/);
  const timePart = parts[0];
  const modifier = (parts[1] || "").toUpperCase();
  const [h, m, s] = timePart.split(":").map((v) => parseInt(v, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  let hours = h;
  if (modifier === "PM" && hours < 12) hours += 12;
  if (modifier === "AM" && hours === 12) hours = 0;
  const dayStart = istDayStart(dateKey);
  if (!dayStart) return null;
  return new Date(
    dayStart.getTime() + hours * 3600000 + m * 60000 + (s || 0) * 1000,
  );
}

/** Sunday is the weekly off; Monday–Saturday are working days. */
export function isWorkingDay(dateKey: string): boolean {
  const date = dateKeyToUTCDate(dateKey);
  if (!date) return true;
  const day = date.getUTCDay();
  return day >= 1 && day <= 6;
}

export function getShiftBounds(dateKey: string) {
  const dayStart = istDayStart(dateKey);
  if (!dayStart) return { shiftStart: null, shiftEnd: null };
  return {
    shiftStart: new Date(dayStart.getTime() + SHIFT_START_MINUTES * 60000),
    shiftEnd: new Date(dayStart.getTime() + SHIFT_END_MINUTES * 60000),
  };
}

const isAutoClosed = (log?: AttendanceLogLike | null) =>
  /auto checked out/i.test(String(log?.workstatus || ""));

const secondsBetween = (later?: Date | null, earlier?: Date | null) => {
  if (!later || !earlier) return 0;
  return Math.max(0, Math.floor((later.getTime() - earlier.getTime()) / 1000));
};

export interface AttendanceMetrics {
  dateKey: string;
  checkInAt: Date;
  checkOutAt: Date | null;
  workSeconds: number;
  earlySeconds: number;
  lateInSeconds: number;
  earlyOutSeconds: number;
  lateSeconds: number;
  extraSeconds: number;
  standardSeconds: number;
  shortfallSeconds: number;
  workingDay: boolean;
  shiftStart: Date | null;
  shiftEnd: Date | null;
  autoClosed: boolean;
  incomplete: boolean;
  running: boolean;
  workHours: string;
  earlyHours: string;
  lateInHours: string;
  earlyOutHours: string;
  lateHours: string;
  extraHours: string;
}

/** Computes work/extra time for one attendance log. */
export function computeAttendanceMetrics(
  log?: AttendanceLogLike | null,
  now = new Date(),
): AttendanceMetrics | null {
  if (!log) return null;

  const todayKey = getISTDateKey(now);
  const dateKey =
    log.logdate || getISTDateKey(log.checkInAt || log.createdAt || now);

  const checkInAt = log.checkInAt
    ? new Date(log.checkInAt)
    : parseLegacyTime(log.intimelog, dateKey);

  let checkOutAt = log.checkOutAt
    ? new Date(log.checkOutAt)
    : log.outtimelog
      ? parseLegacyTime(log.outtimelog, dateKey)
      : null;

  if (!checkInAt || Number.isNaN(checkInAt.getTime())) return null;

  const isToday = dateKey === todayKey;
  const running = !checkOutAt && isToday;
  const incomplete = !checkOutAt && !isToday;

  if (running) checkOutAt = now;

  let workSeconds = Number(log.workSeconds);
  if (!Number.isFinite(workSeconds) || workSeconds <= 0) {
    workSeconds = checkOutAt ? secondsBetween(checkOutAt, checkInAt) : 0;
  }
  if (incomplete) workSeconds = 0;

  const workingDay = isWorkingDay(dateKey);
  const { shiftStart, shiftEnd } = getShiftBounds(dateKey);
  const autoClosed = isAutoClosed(log);

  const earlySeconds =
    workingDay && shiftStart && checkInAt < shiftStart
      ? secondsBetween(shiftStart, checkInAt)
      : 0;

  const lateInSeconds =
    workingDay && shiftStart && checkInAt > shiftStart
      ? secondsBetween(checkInAt, shiftStart)
      : 0;

  const earlyOutSeconds =
    !running &&
    !autoClosed &&
    workingDay &&
    shiftEnd &&
    checkOutAt &&
    checkOutAt < shiftEnd
      ? secondsBetween(shiftEnd, checkOutAt)
      : 0;

  const lateSeconds =
    !autoClosed &&
    workingDay &&
    shiftEnd &&
    checkOutAt &&
    checkOutAt > shiftEnd
      ? secondsBetween(checkOutAt, shiftEnd)
      : 0;

  let extraSeconds = 0;
  if (!autoClosed && !incomplete) {
    extraSeconds = workingDay
      ? Math.max(0, workSeconds - STANDARD_WORK_SECONDS)
      : workSeconds;
  }

  return {
    dateKey,
    checkInAt,
    checkOutAt,
    workSeconds,
    earlySeconds,
    lateInSeconds,
    earlyOutSeconds,
    lateSeconds,
    extraSeconds,
    standardSeconds: STANDARD_WORK_SECONDS,
    shortfallSeconds: workingDay
      ? Math.max(0, STANDARD_WORK_SECONDS - workSeconds)
      : 0,
    workingDay,
    shiftStart,
    shiftEnd,
    autoClosed,
    incomplete,
    running,
    workHours: formatWorkHours(workSeconds),
    earlyHours: formatWorkHours(earlySeconds),
    lateInHours: formatWorkHours(lateInSeconds),
    earlyOutHours: formatWorkHours(earlyOutSeconds),
    lateHours: formatWorkHours(lateSeconds),
    extraHours: formatWorkHours(extraSeconds),
  };
}

/** Sums actual overtime across logs. */
export function sumExtraSeconds(
  logs?: AttendanceLogLike[] | null,
  now = new Date(),
): number {
  return (logs || []).reduce((total, log) => {
    const metrics = computeAttendanceMetrics(log, now);
    return total + (metrics?.extraSeconds || 0);
  }, 0);
}
