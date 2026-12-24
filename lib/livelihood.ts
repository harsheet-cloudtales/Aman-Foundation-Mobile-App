import { normalizeRoleCode } from "@/lib/roles";
import { getISTDateKey } from "@/lib/time";
import type {
  Assignment,
  LivelihoodCategory,
  LivelihoodProgram,
  LivelihoodType,
  MonthlyActivity,
  ProgramComponent,
} from "@/lib/services/livelihood";

export const PROGRAM_NAME_MAX_WORDS = 10;
export const PROGRAM_NAME_MAX_CHARS = 80;
export const PROGRAM_DESC_MAX_WORDS = 50;
export const PROGRAM_DESC_MAX_CHARS = 300;

export const ACTIVITY_STATUSES = ["Pending", "In Progress", "Completed", "Blocked", "Cancelled"];

export const CATEGORY_META: Record<
  LivelihoodCategory,
  {
    label: string;
    /** Index-page tone (web ProgramsIndex): MIXED uses the primary color. */
    badgeBg: string;
    badgeFg: string;
    statColor: string;
    /** Detail-page badge tone (web ProgramDetail CATEGORY_META): MIXED uses indigo. */
    detailBadgeBg: string;
    detailBadgeFg: string;
    backRoute: string;
    backLabel: string;
  }
> = {
  FARM: {
    label: "Farm",
    badgeBg: "#d1fae5",
    badgeFg: "#047857",
    statColor: "#047857",
    detailBadgeBg: "#d1fae5",
    detailBadgeFg: "#047857",
    backRoute: "/livelihood_sugarcane_cultivation",
    backLabel: "Farm Programs",
  },
  NON_FARM: {
    label: "Non-Farm",
    badgeBg: "#fef3c7",
    badgeFg: "#b45309",
    statColor: "#b45309",
    detailBadgeBg: "#fef3c7",
    detailBadgeFg: "#b45309",
    backRoute: "/livelihood_goat_rearing_1",
    backLabel: "Non-Farm Programs",
  },
  MIXED: {
    label: "Integrated",
    badgeBg: "#e6f2ef",
    badgeFg: "#006857",
    statColor: "#006857",
    detailBadgeBg: "#e0e7ff",
    detailBadgeFg: "#4338ca",
    backRoute: "/livelihood_integrated_programs",
    backLabel: "Integrated Programs",
  },
};

export const ACTIVITY_TONES: Record<string, { bg: string; fg: string }> = {
  Pending: { bg: "#f1f5f9", fg: "#334155" },
  "In Progress": { bg: "#dbeafe", fg: "#1d4ed8" },
  Completed: { bg: "#d1fae5", fg: "#047857" },
  Blocked: { bg: "#ffe4e6", fg: "#be123c" },
  Cancelled: { bg: "#f1f5f9", fg: "#64748b" },
};

export function countProgramWords(value: string) {
  return (value || "").trim().split(/\s+/).filter(Boolean).length;
}

export function validateProgramText(name: string, description: string): string {
  const trimmedName = (name || "").trim();
  if (!trimmedName) return "Program name is required";
  if (trimmedName.length > PROGRAM_NAME_MAX_CHARS) {
    return `Program name must be ${PROGRAM_NAME_MAX_CHARS} characters or fewer`;
  }
  if (countProgramWords(trimmedName) > PROGRAM_NAME_MAX_WORDS) {
    return `Program name must be ${PROGRAM_NAME_MAX_WORDS} words or fewer`;
  }
  const trimmedDescription = (description || "").trim();
  if (trimmedDescription.length > PROGRAM_DESC_MAX_CHARS) {
    return `Description must be ${PROGRAM_DESC_MAX_CHARS} characters or fewer`;
  }
  if (countProgramWords(trimmedDescription) > PROGRAM_DESC_MAX_WORDS) {
    return `Description must be ${PROGRAM_DESC_MAX_WORDS} words or fewer`;
  }
  return "";
}

export interface AccessUser {
  id?: string | null;
  roleName?: string | null;
  role?: { name?: string | null } | null;
}

export function isLivelihoodAdmin(user?: AccessUser | null): boolean {
  return normalizeRoleCode(user?.roleName || user?.role?.name) === "ADMIN";
}

export function getLivelihoodAccess(
  user: AccessUser | null | undefined,
  can: (page?: string | null, action?: "READ" | "WRITE") => boolean,
  program?: Pick<LivelihoodProgram, "programManagers"> | null,
) {
  const isAdmin = isLivelihoodAdmin(user);
  const canWriteLivelihood =
    isAdmin ||
    can("livelihood-farm", "WRITE") ||
    can("livelihood-non-farm", "WRITE") ||
    can("livelihood-integrated", "WRITE");
  const isAssignedManager = Boolean(
    user?.id && (program?.programManagers || []).some((manager) => manager.userId === user.id),
  );
  const canManagePeople = isAdmin || isAssignedManager;
  const canManagePlans = canManagePeople && canWriteLivelihood;
  const canManageAssignments = canWriteLivelihood && (isAdmin || isAssignedManager);
  return {
    isAdmin,
    canWriteLivelihood,
    isAssignedManager,
    canManagePeople,
    canManagePlans,
    canManageAssignments,
    canEditProgram: canManagePeople,
    canDeleteProgram: isAdmin,
    canManageStaff: isAdmin,
    canManageFellows: canManagePeople,
  };
}

export function resolveTypeConfig(typeKey?: string | null, types: LivelihoodType[] = []) {
  if (!typeKey) return null;
  return types.find((type) => type.key === typeKey) || null;
}

export function typeLabel(typeKey?: string | null, types: LivelihoodType[] = []) {
  if (!typeKey) return "Program";
  return resolveTypeConfig(typeKey, types)?.label || typeKey.replace(/_/g, " ");
}

export function programComponents(program: LivelihoodProgram | null): ProgramComponent[] {
  if (!program) return [];
  if (program.components?.length) return program.components;
  if (program.type) return [{ typeKey: program.type, target: program.totalTarget }];
  return [];
}

export function effectiveAssignmentType(assignment: Assignment, program: LivelihoodProgram | null) {
  return assignment.typeKey || program?.type || programComponents(program)[0]?.typeKey || "";
}

export function buildDefaultAttrs(config?: LivelihoodType | null): Record<string, unknown> {
  const attrs: Record<string, unknown> = {};
  (config?.fields || []).forEach((field) => {
    attrs[field.name] = field.type === "select" ? field.options?.[0] || "" : "";
  });
  return attrs;
}

export function formatRoleName(role?: { name?: string | null; displayName?: string | null } | null) {
  if (!role) return "";
  if (role.displayName) return role.displayName;
  if (!role.name) return "";
  return role.name
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function formatInr(value: unknown, withDecimals = false) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "₹0";
  return `₹${amount.toLocaleString("en-IN", {
    maximumFractionDigits: withDecimals ? 2 : 0,
  })}`;
}

export function displayAttributeValue(value: unknown, type: string, unit?: string) {
  if (value === null || value === undefined || value === "") return "—";
  if (type === "currency") return formatInr(value);
  if (type === "number") {
    const amount = Number(value);
    if (!Number.isFinite(amount)) return String(value);
    return `${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}${unit ? ` ${unit}` : ""}`;
  }
  return String(value);
}

/* ----------------------------- Activity plan dates ----------------------------- */

export function getCurrentMonthKey() {
  return getISTDateKey().slice(0, 7);
}

export function isValidMonthKey(value: string) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(value || ""));
}

export function shiftMonth(monthKey: string, delta: number) {
  const [year, month] = monthKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function monthLabel(monthKey: string) {
  if (!isValidMonthKey(monthKey)) return monthKey;
  const [year, month] = monthKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function defaultDateForMonth(monthKey: string) {
  const today = getISTDateKey();
  return today.slice(0, 7) === monthKey ? today : `${monthKey}-01`;
}

export function isActivityOverdue(activity: MonthlyActivity) {
  if (activity.status === "Completed" || activity.status === "Cancelled") return false;
  const end = String(activity.endDate || "").slice(0, 10);
  return Boolean(end) && end < getISTDateKey();
}

export function initials(name?: string | null) {
  return (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}
