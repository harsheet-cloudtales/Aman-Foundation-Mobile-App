// Shared role display helpers, mirrored from the web app
// (aman_foundation/src/lib/roles.js) so labels match across platforms.

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Executive Director",
  FELLOW: "Fellow",
  HR: "HR",
  ACCOUNTANT: "Accountant",
  CLASS_ASSISTANT: "Class Assistant",
  FIELD_EXECUTIVE: "Field Executive",
  PROGRAM_COORDINATOR: "Program Coordinator",
  PROGRAM_MANAGER: "Program Manager",
  PROGRAM_LEAD: "Program Lead",
  PROGRAM_DIRECTOR: "Program Director",
  COMMUNITY_RESOURCE_PERSONS_CRP: "Community Resource Persons CRP",
};

export interface RoleLike {
  name?: string | null;
  displayName?: string | null;
}

/**
 * Roles allowed to assign or remove staff and fellows on schools and
 * after-school centres. Class Assistants are deliberately excluded.
 */
export const ASSIGNMENT_ROLES = [
  "PROGRAM_MANAGER",
  "ACCOUNTANT",
  "PROGRAM_COORDINATOR",
  "FIELD_EXECUTIVE",
  "PROGRAM_DIRECTOR",
  "PROGRAM_LEAD",
];

/** Normalises a role code for map lookups only. Never used for storage. */
export function normalizeRoleCode(role?: string | null): string {
  return String(role || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
}

/** Turns a role object or stored role code into its display label. */
export function formatRoleLabel(role?: string | RoleLike | null): string {
  if (!role) return "—";

  if (typeof role === "object") {
    const displayName =
      typeof role.displayName === "string" ? role.displayName.trim() : "";
    if (displayName) return displayName;
    role = role.name ?? "";
  }

  const raw = String(role).trim();
  if (!raw) return "—";

  const normalized = normalizeRoleCode(raw);
  if (ROLE_LABELS[normalized]) return ROLE_LABELS[normalized];

  // Custom/legacy role: preserve the casing exactly, only make separators
  // readable. This keeps labels like "CEO" and "VP Sales" intact.
  return raw.replaceAll("_", " ").replace(/\s+/g, " ").trim();
}

/** Roles that see every record once their page permissions allow it. */
export const GLOBAL_ROLE_CODES = ["ADMIN", "HR"];

/** True for the oversight roles that are never assignment-scoped. */
export function isGlobalRoleName(role?: string | null): boolean {
  return GLOBAL_ROLE_CODES.includes(normalizeRoleCode(role));
}

/**
 * True for field staff assigned through program-manager lists.
 * Fellows are excluded (they are scoped through fellowship assignments).
 */
export function isProgramStaffRole(role?: string | null): boolean {
  const code = normalizeRoleCode(role);
  return Boolean(code) && code !== "FELLOW" && !GLOBAL_ROLE_CODES.includes(code);
}

/** True only for the Executive Director (the ADMIN role). */
export function isAdminRole(role?: string | null): boolean {
  return normalizeRoleCode(role) === "ADMIN";
}

/**
 * Roles that can manage fellow observation records. Mirrors the web pages:
 * ADMIN or any program-staff role (which excludes fellows and HR).
 */
export function canManageObservations(role?: string | null): boolean {
  return isAdminRole(role) || isProgramStaffRole(role);
}

/** Mirrors web `canDeleteRecords`: destructive record actions are ADMIN-only. */
export function canDeleteObservationRecords(role?: string | null): boolean {
  return isAdminRole(role);
}
