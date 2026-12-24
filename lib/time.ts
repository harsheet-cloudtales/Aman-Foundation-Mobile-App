// IST time helpers, mirrored from the web app (aman_foundation/src/lib/time.js).

const IST_OFFSET_MINUTES = 330;

const pad = (value: number) => String(value).padStart(2, "0");

/** Returns the YYYY-MM-DD calendar date in IST for a given instant. */
export function getISTDateKey(value: Date | string | number = new Date()): string {
  const date = value instanceof Date ? value : new Date(value);
  const shifted = new Date(date.getTime() + IST_OFFSET_MINUTES * 60 * 1000);
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(
    shifted.getUTCDate(),
  )}`;
}

/** Parses a YYYY-MM-DD key as a UTC date (used for comparisons). */
export function dateKeyToUTCDate(dateKey?: string | null): Date | null {
  if (!dateKey) return null;
  const match = String(dateKey).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  return new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
  );
}

/** Start of an IST day as a UTC Date. */
export function istDayStart(dateKey?: string | null): Date | null {
  const match = String(dateKey || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  return new Date(`${match[1]}-${match[2]}-${match[3]}T00:00:00.000+05:30`);
}

/** End of an IST day as a UTC Date. */
export function istDayEnd(dateKey?: string | null): Date | null {
  const match = String(dateKey || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  return new Date(`${match[1]}-${match[2]}-${match[3]}T23:59:59.999+05:30`);
}

/** Formats an instant as a 12-hour IST time, e.g. 9:42:05 AM. */
export function formatISTTime(value?: Date | string | number | null): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(date);
}

/** Formats a duration in seconds as H:MM:SS. */
export function formatDuration(totalSeconds?: number | null): string {
  const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remaining = seconds % 60;
  return `${hours}:${pad(minutes)}:${pad(remaining)}`;
}

/** Formats a duration in seconds as "Xh Ym". */
export function formatWorkHours(totalSeconds?: number | null): string {
  const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${hours}h ${minutes}m`;
}

/** Milliseconds until the next IST midnight. */
export function msUntilNextISTMidnight(now = new Date()): number {
  const todayKey = getISTDateKey(now);
  const start = istDayStart(todayKey);
  if (!start) return 0;
  const next = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return Math.max(1000, next.getTime() - now.getTime());
}

/** Formats any date value as DD-MM-YYYY (date-only strings stay stable). */
export function formatDisplayDate(
  value?: Date | string | number | null,
  fallback = "—",
): string {
  if (value === null || value === undefined || value === "") return fallback;

  if (typeof value === "string") {
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (match) return `${match[3]}-${match[2]}-${match[1]}`;
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return `${pad(date.getDate())}-${pad(date.getMonth() + 1)}-${date.getFullYear()}`;
}

/** Formats a date value as DD-MM-YYYY HH:mm. */
export function formatDateTime(
  value?: Date | string | number | null,
  fallback = "—",
): string {
  if (value === null || value === undefined || value === "") return fallback;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return `${formatDisplayDate(value, fallback)} ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}`;
}
