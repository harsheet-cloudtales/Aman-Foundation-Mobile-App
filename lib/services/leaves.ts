import { api } from "@/lib/api";
import type { ApiEnvelope } from "./tasks";

export interface LeaveTypeConfig {
  id?: string;
  key: string;
  name: string;
  code?: string | null;
  active?: boolean;
  paid?: boolean;
  isSystem?: boolean;
  systemType?: string | null;
  holidayNameRequired?: boolean;
  softMaxConsecutive?: boolean;
  policyNote?: string | null;
  annualQuota?: number | null;
  quarterlyQuota?: number | null;
  quotaPeriod?: string | null;
  maxConsecutiveDays?: number | null;
  maxConsecutiveMonths?: number | null;
  minServiceDays?: number | null;
  medicalCertificateAfterDays?: number | null;
  validityDays?: number | null;
  sortOrder?: number | null;
}

export interface LeaveConfigInput {
  key?: string;
  name: string;
  code?: string;
  policyNote?: string;
  annualQuota?: number | string | null;
  quarterlyQuota?: number | string | null;
  quotaPeriod?: string;
  maxConsecutiveDays?: number | string | null;
  maxConsecutiveMonths?: number | string | null;
  softMaxConsecutive?: boolean;
  minServiceDays?: number | string | null;
  medicalCertificateAfterDays?: number | string | null;
  validityDays?: number | string | null;
  paid?: boolean;
  holidayNameRequired?: boolean;
  active?: boolean;
}

export interface LeaveUser {
  id: string;
  name?: string | null;
  email?: string | null;
  username?: string | null;
  mobile?: string | null;
  department?: string | null;
  leavesTaken?: number | null;
  leavesRemaining?: number | null;
  role?: { name?: string; displayName?: string | null; rank?: number | null } | null;
}

export interface CompOffCredit {
  id: string;
  userId?: string;
  workedDate?: string | null;
  expiresAt?: string | null;
  days?: number | null;
  status?: string | null;
}

export interface Leave {
  id: string;
  userId: string;
  type: string;
  leaveTypeKey?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  singleDate?: string | null;
  dates?: string | null;
  days: number;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | string;
  holidayName?: string | null;
  compOffWorkedDate?: string | null;
  compOffCreditId?: string | null;
  compOffCredit?: CompOffCredit | null;
  rejectionReason?: string | null;
  medicalCertificateRequired?: boolean;
  policyFlags?: string[] | null;
  createdAt: string;
  user?: LeaveUser | null;
}

export interface LeavePayload {
  type: string;
  leaveTypeKey: string;
  startDate: string;
  endDate: string;
  singleDate?: string;
  dates: string;
  reason: string;
  holidayName?: string | null;
  compOffWorkedDate?: string | null;
}

export interface LeaveQuarterSummary {
  quarter: number;
  label: string;
  months: string;
  used: number;
  pending: number;
  quota: number | null;
  remaining: number | null;
  available: number | null;
}

export interface LeaveTypeSummary {
  key: string;
  name: string;
  code?: string | null;
  policyNote?: string | null;
  paid: boolean;
  quotaPeriod: string;
  entitlement: number;
  quarterlyQuota?: number | null;
  entitlementLabel?: string;
  maxConsecutiveDays?: number | null;
  maxConsecutiveMonths?: number | null;
  softMaxConsecutive?: boolean;
  minServiceDays?: number | null;
  medicalCertificateAfterDays?: number | null;
  holidayNameRequired?: boolean;
  used: number;
  pending: number;
  remaining: number | null;
  available: number | null;
  quarters: LeaveQuarterSummary[];
  serviceDays?: number | null;
  eligible?: boolean | null;
}

export interface LeaveSummary {
  year: number;
  yearLabel: string;
  types: Record<string, LeaveTypeSummary>;
  totals: {
    paidEntitlement: number;
    paidUsed: number;
    paidPending: number;
    paidAvailable: number;
    byQuarter: {
      quarter: number;
      label: string;
      months: string;
      used: number;
      pending: number;
      cappedTypes: number;
    }[];
  };
  compOff: {
    available: number;
    reserved: number;
    used: number;
    expired: number;
    credits: CompOffCredit[];
  };
}

export interface LeaveBalanceRow {
  user: {
    id: string;
    name?: string | null;
    department?: string | null;
    role?: { name?: string; displayName?: string | null; rank?: number | null } | null;
  };
  totals: {
    paidEntitlement: number;
    paidUsed: number;
    paidPending: number;
    paidAvailable: number;
  };
  types: Record<string, LeaveTypeSummary>;
  compOff: {
    available: number;
    reserved: number;
    used: number;
    expired: number;
  };
}

export interface LeaveBalancesResponse {
  year: number;
  yearLabel: string;
  columns: {
    key: string;
    name: string;
    code?: string | null;
    paid?: boolean;
    quarterlyQuota?: number | null;
  }[];
  rows: LeaveBalanceRow[];
}

export interface TodayLeaveItem {
  id: string;
  user?: { name?: string | null } | null;
  leaveTypes?: string[];
}

export interface TodayLeaveResponse {
  success: boolean;
  data: TodayLeaveItem[];
  meta?: { date?: string; hasTeam?: boolean };
}

function query(params: Record<string, string | number | null | undefined>): string {
  const pairs = Object.entries(params)
    .filter(([, value]) => value !== null && value !== undefined && value !== "")
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  return pairs.length ? `?${pairs.join("&")}` : "";
}

export const leavesApi = {
  list: () => api.get<ApiEnvelope<Leave[]>>("/api/leaves"),
  get: (id: string) => api.get<ApiEnvelope<Leave>>(`/api/leaves/${encodeURIComponent(id)}`),
  configs: () => api.get<ApiEnvelope<LeaveTypeConfig[]>>("/api/leaves/config"),
  create: (payload: LeavePayload) => api.post<ApiEnvelope<Leave>>("/api/leaves", payload),
  update: (id: string, payload: Partial<LeavePayload>) =>
    api.put<ApiEnvelope<Leave>>(`/api/leaves/${encodeURIComponent(id)}`, payload),
  review: (id: string, status: "APPROVED" | "REJECTED", rejectionReason?: string) =>
    api.put<ApiEnvelope<Leave>>(`/api/leaves/${encodeURIComponent(id)}`, {
      status,
      ...(rejectionReason !== undefined ? { rejectionReason } : {}),
    }),
  remove: (id: string) => api.del<ApiEnvelope<null>>(`/api/leaves/${encodeURIComponent(id)}`),

  saveConfigs: (configs: LeaveConfigInput[]) =>
    api.put<ApiEnvelope<LeaveTypeConfig[]>>("/api/leaves/config", { configs }),
  createConfig: (config: LeaveConfigInput) =>
    api.post<ApiEnvelope<LeaveTypeConfig>>("/api/leaves/config", config),
  deleteConfig: (key: string) =>
    api.del<ApiEnvelope<null>>(`/api/leaves/config?key=${encodeURIComponent(key)}`),

  summary: (userId?: string, year?: number) =>
    api.get<ApiEnvelope<LeaveSummary>>(
      `/api/leaves/summary${query({ userId: userId || null, year: year ?? null })}`,
    ),
  balances: (year: number) =>
    api.get<ApiEnvelope<LeaveBalancesResponse>>(`/api/leaves/balances${query({ year })}`),
  today: () => api.get<TodayLeaveResponse>("/api/leaves/today"),
};
