import { api } from "@/lib/api";
import type { ApiEnvelope } from "./tasks";

/** Shared employee/HR types mirroring aman_foundation's /api/users payloads. */

export interface EmployeeRole {
  id?: string;
  name?: string | null;
  displayName?: string | null;
  rank?: number | null;
  description?: string | null;
}

export interface EmployeeManager {
  id: string;
  name?: string | null;
  role?: EmployeeRole | null;
}

export interface EmployeeReference {
  id: string;
  name?: string | null;
  category?: string | null;
}

export interface EmployeeListUser {
  id: string;
  name?: string | null;
  username?: string | null;
  email?: string | null;
  mobile?: string | null;
  status?: string | null;
  department?: string | null;
  employeeId?: string | null;
  inactiveSince?: string | null;
  dateOfJoining?: string | null;
  dateOfLeaving?: string | null;
  avatar?: string | null;
  roleId?: string | null;
  managerId?: string | null;
  manager?: EmployeeManager | null;
  role?: EmployeeRole | null;
  fellow?: { id: string } | null;
  createdAt?: string | null;
}

export interface EmployeeDirectReport {
  id: string;
  name?: string | null;
  employeeId?: string | null;
  status?: string | null;
  role?: EmployeeRole | null;
}

export interface EmployeeDetail extends EmployeeListUser {
  gender?: string | null;
  maritalStatus?: string | null;
  bloodGroup?: string | null;
  address?: string | null;
  state?: string | null;
  district?: string | null;
  block?: string | null;
  village?: string | null;
  landmark?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  aadharNumber?: string | null;
  panCard?: string | null;
  voterId?: string | null;
  highestQualification?: string | null;
  highestQualificationDetail?: string | null;
  bankName?: string | null;
  bankAccountNo?: string | null;
  bankIfsc?: string | null;
  dob?: string | null;
  resignationReason?: string | null;
  directReports?: EmployeeDirectReport[];
  managedSchools?: { school?: EmployeeReference | null }[];
  managedCentres?: { centre?: EmployeeReference | null }[];
  managedLivelihoodPrograms?: { program?: EmployeeReference | null }[];
}

export type EmployeeUpdatePayload = Record<string, unknown>;

export const employeesApi = {
  list: () => api.get<ApiEnvelope<EmployeeListUser[]>>("/api/users"),

  get: (id: string) => api.get<ApiEnvelope<EmployeeDetail>>(`/api/users/${id}`),

  update: (id: string, payload: EmployeeUpdatePayload) =>
    api.patch<ApiEnvelope<Partial<EmployeeDetail>>>(`/api/users/${id}`, payload),

  uploadAvatar: (id: string, formData: FormData) =>
    api.upload<ApiEnvelope<{ avatar?: string }> & { error?: string }>(
      `/api/users/${id}/avatar`,
      formData,
    ),
};

export const assignmentEntityApi = {
  listSchools: () =>
    api.get<ApiEnvelope<EmployeeReference[]>>("/api/schools"),
  listCentres: () =>
    api.get<ApiEnvelope<EmployeeReference[]>>("/api/after-school-centres"),
  listPrograms: () =>
    api.get<ApiEnvelope<{ programs?: EmployeeReference[] } | EmployeeReference[]>>(
      "/api/livelihood/programs",
    ),

  assign: (category: "schools" | "centres" | "programs", entityId: string, userId: string) => {
    const base = {
      schools: `/api/schools/${entityId}`,
      centres: `/api/after-school-centres/${entityId}`,
      programs: `/api/livelihood/programs/${entityId}`,
    }[category];
    return api.post<ApiEnvelope<unknown>>(`${base}/program-managers`, { userId });
  },

  unassign: (category: "schools" | "centres" | "programs", entityId: string, userId: string) => {
    const base = {
      schools: `/api/schools/${entityId}`,
      centres: `/api/after-school-centres/${entityId}`,
      programs: `/api/livelihood/programs/${entityId}`,
    }[category];
    return api.remove<ApiEnvelope<unknown>>(`${base}/program-managers`, { userId });
  },
};
