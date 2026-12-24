import { api } from "@/lib/api";
import type { ApiEnvelope } from "./tasks";

export interface TravelUser {
  id: string;
  name?: string | null;
  email?: string | null;
  department?: string | null;
}

export interface TravelExpenseLine {
  category: string;
  amount: string | number;
  description?: string;
}

export interface TravelExpense {
  id: string;
  travelRequestId?: string;
  actualExpense: number;
  expenseDetails?: TravelExpenseLine[] | null;
  receiptFiles?: string[] | null;
  notes?: string | null;
  submittedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface TravelRequest {
  id: string;
  userId: string;
  destination: string;
  purpose: string;
  startDate: string;
  endDate: string;
  expectedExpenses?: number | null;
  status: string;
  rejectionReason?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  revertReason?: string | null;
  revertedBy?: string | null;
  revertedAt?: string | null;
  resubmittedAt?: string | null;
  revertCount?: number;
  createdAt?: string;
  updatedAt?: string;
  user?: TravelUser | null;
  approver?: TravelUser | null;
  reverter?: TravelUser | null;
  expenses?: TravelExpense[];
}

export interface TravelPayload {
  destination: string;
  purpose: string;
  startDate: string;
  endDate: string;
  expectedExpenses?: number;
}

export interface TravelExpenseLineInput {
  category: string;
  amount: string;
  description: string;
}

export interface PickedTravelFile {
  uri: string;
  name: string;
  type: string;
}

export const TRAVEL_SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "travelDate", label: "Travel date" },
  { value: "destination", label: "Destination A–Z" },
];

/** Matches the web app's end-date validation. */
export function validateTravelDateOrder(startDate: string, endDate: string): string | null {
  if (!startDate || !endDate) return null;
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  if (end.getTime() < start.getTime()) {
    return "End date cannot be before start date.";
  }
  return null;
}

/** Matches the web app's shared validateAmount messages. */
export function validateTravelAmount(
  value: string | number | null | undefined,
  { required = false, min = 0 }: { required?: boolean; min?: number } = {},
): string | null {
  if (value === undefined || value === null || String(value).trim() === "") {
    return required ? "Amount is required." : null;
  }
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "Enter a valid amount.";
  if (amount < min) return `Amount must be at least ${min}.`;
  return null;
}

export function completeExpenseLines(lines: TravelExpenseLineInput[]): TravelExpenseLineInput[] {
  return lines.filter((line) => line.category.trim() && line.amount.trim());
}

/**
 * Builds the multipart payload expected by POST /api/travel-requests/:id/expenses.
 * Only complete lines are sent; the total is computed from those lines.
 */
export function buildTravelExpenseFormData(
  lines: TravelExpenseLineInput[],
  notes: string,
  files: PickedTravelFile[],
): FormData {
  const validLines = completeExpenseLines(lines);
  const totalAmount = validLines.reduce(
    (sum, line) => sum + (parseFloat(line.amount) || 0),
    0,
  );
  const formData = new FormData();
  formData.append("actualExpense", String(totalAmount));
  formData.append("expenseDetails", JSON.stringify(validLines));
  formData.append("notes", notes);
  files.forEach((file, index) => {
    formData.append(`receipt_${index}`, {
      uri: file.uri,
      name: file.name,
      type: file.type,
    } as never);
  });
  return formData;
}

export const travelApi = {
  list: (scope: "mine" | "manage" = "mine") =>
    api.get<ApiEnvelope<TravelRequest[]>>(`/api/travel-requests?scope=${scope}`),
  get: (id: string) => api.get<ApiEnvelope<TravelRequest>>(`/api/travel-requests/${id}`),
  create: (payload: TravelPayload) =>
    api.post<ApiEnvelope<TravelRequest>>("/api/travel-requests", payload),
  review: (
    id: string,
    payload: { status: "APPROVED" | "REJECTED" | "REVERTED" | "COMPLETED"; rejectionReason?: string; revertReason?: string },
  ) => api.patch<ApiEnvelope<TravelRequest>>(`/api/travel-requests/${id}`, payload),
  remove: (id: string) => api.del<ApiEnvelope<null>>(`/api/travel-requests/${id}`),
  resubmit: (id: string, payload: TravelPayload) =>
    api.post<ApiEnvelope<TravelRequest>>(`/api/travel-requests/${id}/resubmit`, payload),
  submitExpense: (id: string, formData: FormData) =>
    api.upload<ApiEnvelope<TravelExpense>>(`/api/travel-requests/${id}/expenses`, formData),
};
