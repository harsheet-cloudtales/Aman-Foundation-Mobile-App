// Task helpers mirrored from the web app's lib/taskSlots.js + dailyTasks.js.

import { getISTDateKey } from "./time";
import { validateDateOrder } from "./validation";

export const TASK_TITLE_MAX_CHARS = 100;
export const TASK_TITLE_MAX_WORDS = 12;

export function countTaskTitleWords(value: unknown): number {
  return String(value ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

/**
 * Returns an error message when the title breaks the shared limit, otherwise
 * null. Blank titles are only rejected when `required` is true.
 */
export function validateTaskTitle(
  value: unknown,
  { required = false }: { required?: boolean } = {},
): string | null {
  const title = String(value ?? "").trim();
  if (!title) return required ? "Task title is required." : null;
  if (title.length > TASK_TITLE_MAX_CHARS) {
    return `Task title must be ${TASK_TITLE_MAX_CHARS} characters or fewer.`;
  }
  if (countTaskTitleWords(title) > TASK_TITLE_MAX_WORDS) {
    return `Task title must be ${TASK_TITLE_MAX_WORDS} words or fewer.`;
  }
  return null;
}

/** Deadline is mandatory for every task and cannot fall before the planned date. */
export function validateTaskDeadline(plannedDate: unknown, deadline: unknown): string | null {
  if (!deadline || !String(deadline).trim()) {
    return "Deadline is required.";
  }
  return validateDateOrder(plannedDate || getISTDateKey(), deadline, {
    startLabel: "Planned date",
    endLabel: "Deadline",
  });
}

export interface TaskPermissionUser {
  id?: string | null;
  roleName?: string | null;
  role?: { name?: string | null } | null;
}

/**
 * A task may be deleted by the Executive Director, by the person who created /
 * assigned it, or by its assignee when it was self-created. A task assigned to
 * someone by another person must not be deletable by the assignee.
 */
export function canDeleteTaskRecord(
  user: TaskPermissionUser | null | undefined,
  task: { assignedById?: string | null; assigneeId?: string | null } | null | undefined,
): boolean {
  if (!user || !task) return false;
  if (user.roleName === "ADMIN" || user.role?.name === "ADMIN") return true;

  const userId = user.id;
  if (!userId) return false;

  if (task.assignedById) return task.assignedById === userId;
  return task.assigneeId === userId;
}

export const TASK_TIME_SLOTS = ["FIRST_HALF", "SECOND_HALF"] as const;

export type TaskTimeSlot = (typeof TASK_TIME_SLOTS)[number];

export const TASK_TIME_SLOT_LABELS: Record<TaskTimeSlot, string> = {
  FIRST_HALF: "First Half",
  SECOND_HALF: "Second Half",
};

export const TASK_TIME_SLOT_COLORS: Record<
  TaskTimeSlot,
  { bg: string; fg: string }
> = {
  FIRST_HALF: { bg: "#fef3c7", fg: "#92400e" },
  SECOND_HALF: { bg: "#e0e7ff", fg: "#3730a3" },
};

export function normalizeTaskTimeSlot(
  value?: string | null,
  fallback: TaskTimeSlot = "FIRST_HALF",
): TaskTimeSlot {
  const normalized = String(value || "").trim().toUpperCase();
  return (TASK_TIME_SLOTS as readonly string[]).includes(normalized)
    ? (normalized as TaskTimeSlot)
    : fallback;
}

/** Defaults a newly-added daily task by the current IST hour. */
export function defaultTaskTimeSlot(now = new Date()): TaskTimeSlot {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const hour = Number(parts.find((part) => part.type === "hour")?.value || 0);
  return hour < 13 ? "FIRST_HALF" : "SECOND_HALF";
}

export interface TaskLike {
  plannedDate?: string | null;
  deadline?: string | null;
  status?: string | null;
}

/** The date a task is considered scheduled for. */
export function taskScheduleDateKey(task?: TaskLike | null): string | null {
  const value = task?.plannedDate || task?.deadline;
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return getISTDateKey(date);
}

/** A task carried forward from an earlier day (overdue / still open). */
export function isTaskCarriedForward(
  task?: TaskLike | null,
  todayKey = getISTDateKey(),
): boolean {
  const key = taskScheduleDateKey(task);
  return Boolean(key && key < todayKey);
}

/** A task genuinely added/planned for the given day. */
export function isTaskForDate(
  task?: TaskLike | null,
  dateKey = getISTDateKey(),
): boolean {
  if (task?.status === "Cancelled") return false;
  return taskScheduleDateKey(task) === dateKey;
}
