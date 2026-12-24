// Profile tab definitions, mirrored from aman_foundation/src/lib/profileTabs.js.

import { LEAVE_DETAILS_TAB } from "./fellowTabs";

// Client-safe Team Check-In constants and helpers, mirrored from
// aman_foundation/src/lib/teamCheckIn.js.
export const TEAM_CHECK_IN_TYPES = [
  { value: "7_DAYS", label: "7 Days" },
  { value: "15_DAYS", label: "15 Days" },
];

export const TEAM_CHECK_IN_TYPE_VALUES = TEAM_CHECK_IN_TYPES.map((item) => item.value);

export const DEFAULT_CHECK_IN_TYPE = "7_DAYS";

export const TEAM_CHECK_IN_EXCLUDED_ROLES = ["FELLOW"];

export function canRoleHaveTeamCheckIn(roleName?: string | null): boolean {
  return Boolean(roleName) && !TEAM_CHECK_IN_EXCLUDED_ROLES.includes(String(roleName));
}

export function normalizeCheckInType(value?: string | null): string {
  const normalized = String(value || "").trim().toUpperCase();
  return TEAM_CHECK_IN_TYPE_VALUES.includes(normalized) ? normalized : DEFAULT_CHECK_IN_TYPE;
}

export function checkInTypeLabel(value?: string | null): string {
  const match = TEAM_CHECK_IN_TYPES.find((item) => item.value === value);
  return match ? match.label : "7 Days";
}

export const PROMISE_STATUSES = [
  "Pending",
  "In Progress",
  "Completed",
  "Blocked",
  "Cancelled",
];

export function normalizePromiseStatus(value?: string | null): string {
  const normalized = String(value || "").trim();
  const match = PROMISE_STATUSES.find(
    (status) => status.toLowerCase() === normalized.toLowerCase(),
  );
  return match || "Pending";
}

// Profile tabs for roles that do not have a fellow workspace.
export const STAFF_PROFILE_TABS = [
  { label: "Personal Details", slug: "personal-details", icon: "badge" },
  { label: "Monthly Planner", slug: "monthly-planner", icon: "calendar_month" },
  { label: "Assignments", slug: "assignments", icon: "assignment_ind" },
];

export const DEFAULT_STAFF_PROFILE_TAB = "Personal Details";

export const TEAM_CHECK_IN_TAB = {
  label: "Team CheckIn",
  slug: "team-checkin",
  icon: "fact_check",
};

export const EMPLOYEE_DETAIL_TABS = [
  { label: "Personal Details", slug: "personal-details", icon: "badge" },
  { label: "Monthly Planner", slug: "monthly-planner", icon: "calendar_month" },
  { label: "Assignments", slug: "assignments", icon: "assignment_ind" },
  LEAVE_DETAILS_TAB,
];

export const DEFAULT_EMPLOYEE_DETAIL_TAB = "Personal Details";

function withTeamCheckInTab<T extends { label: string; slug: string; icon: string }>(
  tabs: T[],
  roleName?: string | null,
): T[] {
  if (!canRoleHaveTeamCheckIn(roleName)) return tabs;
  return [...tabs, TEAM_CHECK_IN_TAB as T];
}

export function getStaffProfileTabs(roleName?: string | null) {
  const tabs =
    roleName === "ADMIN"
      ? STAFF_PROFILE_TABS.filter((tab) => tab.slug !== "assignments")
      : STAFF_PROFILE_TABS;
  return withTeamCheckInTab(tabs, roleName);
}

export function getEmployeeDetailTabs(roleName?: string | null) {
  const tabs =
    roleName === "ADMIN"
      ? EMPLOYEE_DETAIL_TABS.filter((tab) => tab.slug !== "assignments")
      : EMPLOYEE_DETAIL_TABS;
  return withTeamCheckInTab(tabs, roleName);
}
