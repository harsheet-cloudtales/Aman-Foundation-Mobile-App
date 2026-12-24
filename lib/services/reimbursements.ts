import { api, getApiBaseUrl } from "@/lib/api";
import type { ApiEnvelope } from "./tasks";

export interface ReimbursementRole {
  name?: string | null;
  displayName?: string | null;
  rank?: number | null;
}

export interface ReimbursementUser {
  id: string;
  name?: string | null;
  email?: string | null;
  department?: string | null;
  mobile?: string | null;
  role?: ReimbursementRole | null;
}

export interface ReimbursementPerson {
  id: string;
  name?: string | null;
}

export interface ReimbursementItem {
  id: string;
  expenseDate: string;
  category: string;
  description: string;
  amount: number;
  approvedAmount?: number | null;
  receiptFiles?: string[] | null;
}

export interface Reimbursement {
  id: string;
  userId: string;
  title: string;
  purpose?: string | null;
  notes?: string | null;
  bankName?: string | null;
  bankAccountNo?: string | null;
  bankIfsc?: string | null;
  totalClaimed: number;
  totalApproved?: number | null;
  totalReimbursed?: number | null;
  status: string;
  rejectionReason?: string | null;
  verificationNotes?: string | null;
  verifiedBy?: string | null;
  verifiedAt?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  reimbursedBy?: string | null;
  reimbursedAt?: string | null;
  paymentMode?: string | null;
  paymentReference?: string | null;
  paymentNotes?: string | null;
  createdAt?: string;
  updatedAt?: string;
  user?: ReimbursementUser | null;
  verifier?: ReimbursementPerson | null;
  approver?: ReimbursementPerson | null;
  reimburser?: ReimbursementPerson | null;
  items?: ReimbursementItem[];
}

export interface ReimbursementFormItem {
  expenseDate: string;
  category: string;
  description: string;
  amount: string;
  existingReceiptFiles?: string[];
}

export interface ReimbursementFormValues {
  title: string;
  purpose: string;
  notes: string;
  bankName: string;
  bankAccountNo: string;
  bankIfsc: string;
  items: ReimbursementFormItem[];
}

export interface ReimbursementPaymentPayload {
  action: "REIMBURSE";
  reimbursedAmount: number;
  paymentMode: string;
  reimbursedAt: string;
  paymentReference: string;
  paymentNotes: string;
}

export const REIMBURSEMENT_CATEGORIES = [
  "Travel",
  "Food & Meals",
  "Accommodation",
  "Office Supplies",
  "Program / Field Activity",
  "Communication",
  "Medical",
  "Other",
];

export const PAYMENT_MODES = ["Cash", "UPI", "Bank Transfer", "Cheque", "Other"];

export const REIMBURSEMENT_STATUSES = [
  "PENDING",
  "VERIFIED",
  "APPROVED",
  "REJECTED",
  "REIMBURSED",
];

const STATUS_LABELS: Record<string, string> = {
  PENDING: "Pending",
  VERIFIED: "Verified",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  REIMBURSED: "Reimbursed",
};

export function formatReimbursementStatus(status?: string | null): string {
  if (!status) return "—";
  return STATUS_LABELS[status] || status.charAt(0) + status.slice(1).toLowerCase();
}

export function formatReimbursementRole(
  role?: ReimbursementRole | null,
): string {
  if (!role?.name) return "";
  return role.displayName || role.name;
}

/** Convert an API upload path into an absolute URL reachable from the device. */
export function resolveReceiptUrl(value: string): string {
  if (!value) return value;
  if (/^https?:\/\//i.test(value)) return value;
  const base = getApiBaseUrl().replace(/\/+$/, "");
  return `${base}${value.startsWith("/") ? "" : "/"}${value}`;
}

/** The reimbursement endpoints consume multipart form data, not JSON. */
export function buildReimbursementFormData(
  values: ReimbursementFormValues,
  files: Record<number, { uri: string; name: string; type: string }[]>,
): FormData {
  const form = new FormData();
  form.append("title", values.title.trim());
  form.append("purpose", values.purpose.trim());
  form.append("notes", values.notes.trim());
  form.append("bankName", values.bankName.trim());
  form.append("bankAccountNo", values.bankAccountNo.trim());
  form.append("bankIfsc", values.bankIfsc.trim());
  form.append(
    "items",
    JSON.stringify(
      values.items.map((item) => ({
        expenseDate: item.expenseDate,
        category: item.category,
        description: item.description.trim(),
        amount: Number.parseFloat(item.amount),
        existingReceiptFiles: item.existingReceiptFiles || [],
      })),
    ),
  );
  Object.entries(files).forEach(([index, list]) => {
    list.forEach((file, fileIndex) => {
      form.append(`receipt_${index}_${fileIndex}`, {
        uri: file.uri,
        name: file.name,
        type: file.type,
      } as never);
    });
  });
  return form;
}

export const reimbursementsApi = {
  list: (scope: "mine" | "manage" = "mine") =>
    api.get<ApiEnvelope<Reimbursement[]>>(`/api/reimbursements?scope=${scope}`),
  get: (id: string) =>
    api.get<ApiEnvelope<Reimbursement>>(`/api/reimbursements/${id}`),
  create: (form: FormData) =>
    api.upload<ApiEnvelope<Reimbursement>>("/api/reimbursements", form),
  update: (id: string, form: FormData) =>
    api.upload<ApiEnvelope<Reimbursement>>(
      `/api/reimbursements/${id}`,
      form,
      undefined,
      "PUT",
    ),
  remove: (id: string) => api.del<ApiEnvelope<null>>(`/api/reimbursements/${id}`),
  action: (id: string, payload: Record<string, unknown>) =>
    api.patch<ApiEnvelope<Reimbursement>>(`/api/reimbursements/${id}`, payload),
};
