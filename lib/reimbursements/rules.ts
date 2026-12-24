import { normalizeRoleCode } from "@/lib/roles";
import type { Reimbursement, ReimbursementFormItem } from "@/lib/services/reimbursements";

export type CanFn = (
  page?: string | null,
  action?: "READ" | "WRITE",
) => boolean;

export interface ReimbursementAccess {
  userId?: string | null;
  roleName?: string | null;
  can: CanFn;
}

export function isReimbursementAdmin(access: Pick<ReimbursementAccess, "roleName">) {
  return normalizeRoleCode(access.roleName) === "ADMIN";
}

export function isReimbursementAccountant(access: Pick<ReimbursementAccess, "roleName">) {
  return normalizeRoleCode(access.roleName) === "ACCOUNTANT";
}

export function canOwnRead(access: ReimbursementAccess) {
  return access.can("reimbursements", "READ");
}

export function canOwnWrite(access: ReimbursementAccess) {
  return access.can("reimbursements", "WRITE");
}

export function canManageRead(access: ReimbursementAccess) {
  return access.can("reimbursement-management", "READ");
}

export function canManageWrite(access: ReimbursementAccess) {
  return access.can("reimbursement-management", "WRITE");
}

export function canSubmitClaim(access: ReimbursementAccess) {
  return !isReimbursementAdmin(access) && canOwnWrite(access);
}

export function canEditClaim(access: ReimbursementAccess, claim: Reimbursement) {
  return (
    !isReimbursementAdmin(access) &&
    claim.userId === access.userId &&
    claim.status === "PENDING" &&
    canOwnWrite(access)
  );
}

export function canVerifyClaim(access: ReimbursementAccess, claim: Reimbursement) {
  return (
    !isReimbursementAdmin(access) &&
    canManageWrite(access) &&
    claim.status === "PENDING" &&
    claim.userId !== access.userId
  );
}

export function canApproveClaim(access: ReimbursementAccess, claim: Reimbursement) {
  return (
    isReimbursementAdmin(access) &&
    (claim.status === "PENDING" || claim.status === "VERIFIED")
  );
}

export function canRejectClaim(access: ReimbursementAccess, claim: Reimbursement) {
  if (isReimbursementAdmin(access)) {
    return claim.status === "PENDING" || claim.status === "VERIFIED";
  }
  return (
    canManageWrite(access) &&
    claim.status === "PENDING" &&
    claim.userId !== access.userId
  );
}

export function canReimburseClaim(access: ReimbursementAccess, claim: Reimbursement) {
  return (
    canManageWrite(access) &&
    (isReimbursementAdmin(access) || isReimbursementAccountant(access)) &&
    claim.status === "APPROVED"
  );
}

export function canDeleteClaim(access: ReimbursementAccess) {
  return isReimbursementAdmin(access) && canManageWrite(access);
}

export function canShowWorkflow(access: ReimbursementAccess, claim: Reimbursement) {
  return (
    canVerifyClaim(access, claim) ||
    canApproveClaim(access, claim) ||
    canRejectClaim(access, claim) ||
    canReimburseClaim(access, claim)
  );
}

export function claimPrimaryAction(
  access: ReimbursementAccess,
  claim: Reimbursement,
): { label: string; icon: string } {
  if (clm(claim, "PENDING") && isReimbursementAdmin(access)) {
    return { label: "Approve Claim", icon: "approval" };
  }
  if (canVerifyClaim(access, claim)) {
    return { label: "Verify Claim", icon: "rate-review" };
  }
  if (clm(claim, "VERIFIED") && isReimbursementAdmin(access)) {
    return { label: "Approve Claim", icon: "approval" };
  }
  if (canReimburseClaim(access, claim)) {
    return { label: "Record Payment", icon: "payments" };
  }
  return { label: "View Details", icon: "visibility" };
}

function clm(claim: Reimbursement, status: string) {
  return claim.status === status;
}

// ============================================
// TOTALS / FILTERING / SORTING
// ============================================

export interface ReimbursementTotals {
  pending: number;
  pendingCount: number;
  verified: number;
  verifiedCount: number;
  approved: number;
  approvedCount: number;
  reimbursed: number;
}

export function computeReimbursementTotals(
  claims: Reimbursement[],
): ReimbursementTotals {
  return claims.reduce<ReimbursementTotals>(
    (accumulator, claim) => {
      const claimed = Number(claim.totalClaimed || 0);
      if (claim.status === "PENDING") {
        accumulator.pending += claimed;
        accumulator.pendingCount += 1;
      }
      if (claim.status === "VERIFIED") {
        accumulator.verified += Number(claim.totalApproved ?? claimed);
        accumulator.verifiedCount += 1;
      }
      if (claim.status === "APPROVED") {
        accumulator.approved += Number(claim.totalApproved ?? claimed);
        accumulator.approvedCount += 1;
      }
      if (claim.status === "REIMBURSED") {
        accumulator.reimbursed += Number(
          claim.totalReimbursed ?? claim.totalApproved ?? claimed,
        );
      }
      return accumulator;
    },
    {
      pending: 0,
      pendingCount: 0,
      verified: 0,
      verifiedCount: 0,
      approved: 0,
      approvedCount: 0,
      reimbursed: 0,
    },
  );
}

function claimYear(claim: Reimbursement): string {
  const date = new Date(claim.createdAt || Date.now());
  return Number.isNaN(date.getTime()) ? "" : String(date.getFullYear());
}

export function filterReimbursementClaims(
  claims: Reimbursement[],
  options: {
    scope: "mine" | "manage";
    status: string;
    staff: string;
    search: string;
  },
): Reimbursement[] {
  const query = options.search.trim().toLowerCase();
  return claims.filter((claim) => {
    const matchesStatus =
      options.status === "ALL" || claim.status === options.status;
    const matchesStaff =
      options.scope !== "manage" ||
      options.staff === "All" ||
      claim.user?.name === options.staff;

    let matchesSearch = true;
    if (query) {
      if (options.scope === "manage") {
        matchesSearch = `${claim.title || ""} ${claim.purpose || ""} ${claim.user?.name || ""}`
          .toLowerCase()
          .includes(query);
      } else {
        matchesSearch =
          (claim.title || "").toLowerCase().includes(query) ||
          (claim.purpose || "").toLowerCase().includes(query) ||
          claimYear(claim).includes(query);
      }
    }

    return matchesStatus && matchesStaff && matchesSearch;
  });
}

export function sortReimbursementClaims(
  claims: Reimbursement[],
  sortBy: string,
): Reimbursement[] {
  const list = [...claims];
  switch (sortBy) {
    case "oldest":
      return list.sort(
        (a, b) =>
          new Date(a.createdAt || 0).getTime() -
          new Date(b.createdAt || 0).getTime(),
      );
    case "amount":
      return list.sort(
        (a, b) => Number(b.totalClaimed || 0) - Number(a.totalClaimed || 0),
      );
    case "title":
      return list.sort((a, b) => (a.title || "").localeCompare(b.title || ""));
    default:
      return list.sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() -
          new Date(a.createdAt || 0).getTime(),
      );
  }
}

// ============================================
// VALIDATION / FORMAT HELPERS
// ============================================

export const RECEIPT_MAX_BYTES = 10 * 1024 * 1024;
const RECEIPT_EXTENSIONS = ["pdf", "jpg", "jpeg", "png", "webp", "heic", "heif"];
const RECEIPT_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
];

export function validateReceiptSelection(file: {
  name?: string | null;
  type?: string | null;
  size?: number | null;
}): string | null {
  if (file.size && file.size > RECEIPT_MAX_BYTES) {
    return `Receipt "${file.name || "file"}" is larger than 10 MB.`;
  }
  const extension = (file.name || "").split(".").pop()?.toLowerCase() || "";
  const mimeAllowed = RECEIPT_MIME_TYPES.includes(
    String(file.type || "").toLowerCase(),
  );
  if (!mimeAllowed && !RECEIPT_EXTENSIONS.includes(extension)) {
    return `Receipt "${file.name || "file"}" must be a PDF or an image (JPG, PNG, WEBP, HEIC).`;
  }
  return null;
}

export function validateClaimItem(
  item: ReimbursementFormItem,
  index: number,
): string | null {
  if (!item.expenseDate || !/^\d{4}-\d{2}-\d{2}$/.test(item.expenseDate)) {
    return `Select a date for expense line ${index + 1}.`;
  }
  if (isFutureIsoDate(item.expenseDate)) {
    return `Expense line ${index + 1} cannot have a future date.`;
  }
  if (!item.category?.trim()) {
    return `Select a category for expense line ${index + 1}.`;
  }
  if (!item.description?.trim()) {
    return `Add a description for expense line ${index + 1}.`;
  }
  const amount = Number.parseFloat(item.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return `Enter a valid amount for expense line ${index + 1}.`;
  }
  return null;
}

export function isFutureIsoDate(isoDate: string): boolean {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const value = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    23,
    59,
    59,
    999,
  );
  return value.getTime() > Date.now();
}

/**
 * Reads the calendar date stored by the API without letting the device timezone
 * shift a date-only value to the previous/next day.
 */
export function expenseDateToInput(value?: string | null): string {
  if (!value) return "";
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}
