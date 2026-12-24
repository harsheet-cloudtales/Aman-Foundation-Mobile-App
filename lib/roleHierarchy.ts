// Reporting-line role hierarchy, mirrored from
// aman_foundation/src/lib/roleHierarchy.js.

export interface RoleLike {
  name?: string | null;
  displayName?: string | null;
  rank?: number | null;
}

export interface HierarchyUser {
  id?: string;
  name?: string | null;
  status?: string | null;
  roleName?: string | null;
  role?: RoleLike | string | null;
}

/** Default seniority for the built-in roles. */
export const ROLE_RANKS: Record<string, number> = {
  FELLOW: 10,
  CLASS_ASSISTANT: 20,
  FIELD_EXECUTIVE: 30,
  PROGRAM_COORDINATOR: 40,
  PROGRAM_MANAGER: 50,
  PROGRAM_LEAD: 60,
  PROGRAM_DIRECTOR: 70,
  ADMIN: 1000,
};

/** Custom roles (and non-chain roles like HR) fall back to this rank. */
export const DEFAULT_CUSTOM_ROLE_RANK = 10;

function roleNameOf(role?: RoleLike | string | null): string {
  if (!role) return "";
  if (typeof role === "object") return String(role.name || "").trim();
  return String(role).trim();
}

/**
 * Resolves the seniority rank for a role object or role name.
 * A role's stored `rank` always wins; built-in roles fall back to ROLE_RANKS.
 */
export function getRoleRank(role?: RoleLike | string | null): number | null {
  if (role && typeof role === "object" && Number.isFinite(role.rank)) {
    return Number(role.rank);
  }
  const name = roleNameOf(role);
  if (!name) return null;
  if (ROLE_RANKS[name] !== undefined) return ROLE_RANKS[name];
  return DEFAULT_CUSTOM_ROLE_RANK;
}

/**
 * True when `managerRole` is a valid reporting role for `targetRole`.
 * Both arguments may be role objects ({ name, rank }) or role name strings.
 *  - ADMIN sits at the top and never reports to anyone.
 *  - ADMIN can manage every other role.
 *  - FELLOW can never be a manager.
 *  - Everyone else may report to a strictly more senior role.
 */
export function isManagerRoleAllowed(
  targetRole?: RoleLike | string | null,
  managerRole?: RoleLike | string | null,
): boolean {
  const targetName = roleNameOf(targetRole);
  const managerName = roleNameOf(managerRole);
  if (!targetName || !managerName) return false;
  if (targetName === "ADMIN") return false;
  if (managerName === "ADMIN") return true;
  if (managerName === "FELLOW") return false;

  const targetRank = getRoleRank(targetRole);
  const managerRank = getRoleRank(managerRole);
  if (targetRank === null || managerRank === null) return false;

  return managerRank > targetRank;
}

/** Filters a user list down to valid manager options for the target role. */
export function getManagerCandidates<T extends HierarchyUser>(
  users: T[] | null | undefined,
  targetRole?: RoleLike | string | null,
  { excludeUserId, activeOnly = true }: { excludeUserId?: string | null; activeOnly?: boolean } = {},
): T[] {
  return (users || []).filter((user) => {
    if (!user) return false;
    if (excludeUserId && user.id === excludeUserId) return false;
    if (activeOnly && user.status && user.status !== "ACTIVE") return false;
    return isManagerRoleAllowed(targetRole, user.role || user.roleName);
  });
}
