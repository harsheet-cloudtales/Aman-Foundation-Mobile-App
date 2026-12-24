import { api } from "@/lib/api";
import type { ApiEnvelope } from "./tasks";

export interface AdminUser {
  id: string;
  name?: string | null;
  username?: string | null;
  email?: string | null;
  mobile?: string | null;
  status: string;
  department?: string | null;
  employeeId?: string | null;
  roleId?: string | null;
  managerId?: string | null;
  manager?: { id: string; name?: string | null; role?: AdminRole | null } | null;
  role?: AdminRole | null;
  createdById?: string | null;
  avatar?: string | null;
  createdAt?: string;
  inactiveSince?: string | null;
  dateOfJoining?: string | null;
  dateOfLeaving?: string | null;
}

export interface AdminRole {
  id: string;
  name: string;
  displayName?: string | null;
  rank?: number | null;
  description?: string | null;
  displayInRegister?: boolean;
}

export interface Permission {
  id: string;
  app?: string;
  page: string;
  action: string;
}

export interface UserPermissionOverride {
  id?: string;
  userId?: string;
  permissionId: string;
  type: "GRANT" | "DENY";
  permission?: Permission;
}

export interface CreateUserPayload {
  name: string;
  email: string;
  password: string;
  roleId: string;
  mobile: string;
  department: string;
  managerId?: string | null;
}

export interface DashboardKpiOption {
  key: string;
  label: string;
  group?: string;
  allowed?: boolean;
}

export interface DashboardLinkOption {
  key: string;
  label: string;
  allowed?: boolean;
}

export interface DashboardSectionOption {
  id: string;
  title: string;
  links: DashboardLinkOption[];
}

export interface DashboardConfig {
  kpiKeys: string[];
  linkKeys: string[];
}

export interface UserDashboardOptions {
  kpis: DashboardKpiOption[];
  sections: DashboardSectionOption[];
  defaults?: Partial<DashboardConfig>;
  config?: DashboardConfig | null;
}

export const adminApi = {
  users: () => api.get<ApiEnvelope<AdminUser[]>>("/api/users"),
  user: (id: string) => api.get<ApiEnvelope<AdminUser>>(`/api/users/${id}`),
  createUser: (payload: CreateUserPayload) => api.post<ApiEnvelope<AdminUser>>("/api/users", payload),
  updateUser: (id: string, payload: Record<string, unknown>) =>
    api.patch<ApiEnvelope<AdminUser>>(`/api/users/${id}`, payload),
  deleteUser: (id: string) => api.del<ApiEnvelope<null>>(`/api/users/${id}`),
  setUserStatus: (id: string, status: string, department?: string) =>
    api.patch<ApiEnvelope<AdminUser>>(`/api/users/${id}/status`, {
      status,
      ...(department ? { department } : {}),
    }),
  setUserRole: (id: string, roleId: string) =>
    api.patch<ApiEnvelope<AdminUser>>(`/api/users/${id}/role`, { roleId }),
  resetUserPassword: (id: string, newPassword: string) =>
    api.patch<ApiEnvelope<unknown>>(`/api/users/${id}/password`, { newPassword }),
  roles: () => api.get<ApiEnvelope<AdminRole[]>>("/api/roles?all=true"),
  createRole: (payload: {
    displayName: string;
    description?: string;
    rank?: number;
    displayInRegister?: boolean;
  }) => api.post<ApiEnvelope<AdminRole>>("/api/roles", payload),
  updateRole: (
    id: string,
    payload: {
      displayName?: string;
      description?: string;
      rank?: number;
      displayInRegister?: boolean;
    },
  ) => api.patch<ApiEnvelope<AdminRole>>(`/api/roles/${id}`, payload),
  deleteRole: (id: string) => api.del<ApiEnvelope<null>>(`/api/roles/${id}`),
  permissions: () => api.get<ApiEnvelope<Permission[]>>("/api/permissions"),
  rolePermissions: (roleId: string) =>
    api.get<ApiEnvelope<Permission[]>>(`/api/roles/${roleId}/permissions`),
  saveRolePermissions: (roleId: string, permissionIds: string[]) =>
    api.post<ApiEnvelope<null>>(`/api/roles/${roleId}/permissions`, { permissionIds }),
  userPermissions: (userId: string) =>
    api.get<ApiEnvelope<UserPermissionOverride[]>>(`/api/users/${userId}/permissions`),
  setUserPermission: (userId: string, permissionId: string, type: "GRANT" | "DENY") =>
    api.patch<ApiEnvelope<unknown>>(`/api/users/${userId}/permissions`, { permissionId, type }),
  removeUserPermission: (userId: string, permissionId: string) =>
    api.del<ApiEnvelope<null>>(
      `/api/users/${userId}/permissions?permissionId=${encodeURIComponent(permissionId)}`,
    ),
  userDashboardOptions: (userId: string) =>
    api.get<ApiEnvelope<UserDashboardOptions>>(`/api/users/${userId}/dashboard/options`),
  userDashboard: (userId: string) =>
    api.get<ApiEnvelope<DashboardConfig | null>>(`/api/users/${userId}/dashboard`),
  saveUserDashboard: (userId: string, config: DashboardConfig) =>
    api.put<ApiEnvelope<DashboardConfig>>(`/api/users/${userId}/dashboard`, config),
  resetUserDashboard: (userId: string) =>
    api.del<ApiEnvelope<null>>(`/api/users/${userId}/dashboard`),
  roleDashboardOptions: (roleId: string) =>
    api.get<ApiEnvelope<UserDashboardOptions>>(`/api/roles/${roleId}/dashboard/options`),
  roleDashboard: (roleId: string) =>
    api.get<ApiEnvelope<DashboardConfig | null>>(`/api/roles/${roleId}/dashboard`),
  saveRoleDashboard: (roleId: string, config: DashboardConfig) =>
    api.put<ApiEnvelope<DashboardConfig>>(`/api/roles/${roleId}/dashboard`, config),
  resetRoleDashboard: (roleId: string) =>
    api.del<ApiEnvelope<null>>(`/api/roles/${roleId}/dashboard`),
};
