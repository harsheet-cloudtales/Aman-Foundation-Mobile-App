import { normalizeRoleCode, isProgramStaffRole } from "./roles";

export const POLICY_ADMIN_ROLES = ["ADMIN", "EXECUTIVE_DIRECTOR", "SUPER_ADMIN"];
export const HOLIDAY_MANAGER_ROLES = ["ADMIN", "HR", "EXECUTIVE_DIRECTOR", "SUPER_ADMIN"];
export const NO_SELF_APPLY_ROLES = ["ADMIN", "EXECUTIVE_DIRECTOR", "SUPER_ADMIN"];
export const PERIOD_LOCKED_KEYS = ["COMP_OFF", "MATERNITY", "PATERNITY", "BEREAVEMENT", "LWP"];

export function canManageLeavePolicy(roleName?: string | null): boolean {
  return POLICY_ADMIN_ROLES.includes(normalizeRoleCode(roleName));
}

export function canManageHolidays(roleName?: string | null): boolean {
  return HOLIDAY_MANAGER_ROLES.includes(normalizeRoleCode(roleName));
}

/**
 * Mirrors the web Leave Management page:
 * policy admins + HR + every program-staff role (all non-Admin/HR/non-Fellow
 * roles, including custom/legacy roles).
 */
export function canReviewLeaves(roleName?: string | null): boolean {
  const code = normalizeRoleCode(roleName);
  return (
    POLICY_ADMIN_ROLES.includes(code) ||
    code === "HR" ||
    isProgramStaffRole(code)
  );
}

/** Mirrors the web Apply button visibility (also requires leaves WRITE). */
export function canSelfApplyLeaves(roleName: string | null | undefined, canWrite: boolean): boolean {
  return canWrite && !NO_SELF_APPLY_ROLES.includes(normalizeRoleCode(roleName));
}
