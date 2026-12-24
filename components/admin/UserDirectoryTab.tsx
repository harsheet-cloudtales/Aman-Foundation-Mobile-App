import { MaterialIcons } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useToast } from "@/context/ToastContext";
import { errorMessage } from "@/lib/format";
import { getDefaultDepartment, getDepartmentChoices } from "@/lib/organization";
import { formatRoleLabel } from "@/lib/roles";
import { adminApi, type AdminRole, type AdminUser } from "@/lib/services/admin";
import { ADMIN } from "./theme";
import {
  AdminBadge,
  AdminConfirm,
  AdminEmpty,
  AdminLoading,
  AdminNotice,
  AdminPill,
  AdminSelect,
  AdminSheet,
} from "./AdminUI";
import { DashboardConfigModal } from "./DashboardConfigModal";
import { EditRoleModal } from "./EditRoleModal";
import { ReportsToModal } from "./ReportsToModal";
import { ResetPasswordModal } from "./ResetPasswordModal";
import { UserPermissionsModal } from "./UserPermissionsModal";

const USERS_PER_PAGE = 10;

export type UserSortKey = "name" | "username" | "email" | "role" | "status";
export type UserSortDir = "asc" | "desc";
export interface UserSortState {
  key: UserSortKey;
  dir: UserSortDir;
}

const SORT_OPTIONS: { key: UserSortKey; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "username", label: "Username" },
  { key: "email", label: "Email Address" },
  { key: "role", label: "Role" },
  { key: "status", label: "Status" },
];

function sortValue(user: AdminUser, key: UserSortKey): string {
  switch (key) {
    case "username":
      return user.username || "";
    case "email":
      return user.email || "";
    case "role":
      return formatRoleLabel(user.role);
    case "status":
      return user.status || "";
    case "name":
    default:
      return user.name || user.username || "";
  }
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

export type UserDirectoryMode = "active" | "deactivated" | "approvals";

export function UserDirectoryTab({
  mode,
  users,
  roles,
  currentUserId,
  loading,
  error,
  search,
  onSearchChange,
  sort,
  onSortChange,
  onRetry,
  onLocalPatch,
  onLocalRemove,
  onReload,
}: {
  mode: UserDirectoryMode;
  users: AdminUser[];
  roles: AdminRole[];
  currentUserId?: string;
  loading: boolean;
  error: string | null;
  search: string;
  onSearchChange: (value: string) => void;
  sort: UserSortState;
  onSortChange: (sort: UserSortState) => void;
  onRetry: () => void;
  onLocalPatch: (userId: string, patch: Partial<AdminUser>) => void;
  onLocalRemove: (userId: string) => void;
  onReload: (silent?: boolean) => Promise<void>;
}) {
  const toast = useToast();
  const [sortOpen, setSortOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const [deactivateTarget, setDeactivateTarget] = useState<AdminUser | null>(null);
  const [deactivating, setDeactivating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<AdminUser | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [selectedDepartments, setSelectedDepartments] = useState<Record<string, string>>({});
  const [reportsUser, setReportsUser] = useState<AdminUser | null>(null);
  const [editRoleUser, setEditRoleUser] = useState<AdminUser | null>(null);
  const [resetUser, setResetUser] = useState<AdminUser | null>(null);
  const [permissionsUser, setPermissionsUser] = useState<AdminUser | null>(null);
  const [dashboardUser, setDashboardUser] = useState<AdminUser | null>(null);

  const directoryUsers = useMemo(
    () =>
      users.filter((person) => {
        if (mode === "active") return person.status === "ACTIVE";
        if (mode === "approvals") return person.status === "PENDING";
        return person.status === "INACTIVE" || person.status === "REJECTED";
      }),
    [users, mode],
  );

  const filteredUsers = useMemo(() => {
    const needle = search.trim().toLowerCase();
    let list = directoryUsers;
    if (needle) {
      list = list.filter(
        (person) =>
          (person.name && person.name.toLowerCase().includes(needle)) ||
          (person.username && person.username.toLowerCase().includes(needle)) ||
          (person.email && person.email.toLowerCase().includes(needle)) ||
          (person.mobile && person.mobile.includes(needle)),
      );
    }
    return [...list].sort((a, b) => {
      const left = sortValue(a, sort.key);
      const right = sortValue(b, sort.key);
      const comparison = String(left).localeCompare(String(right), undefined, {
        sensitivity: "base",
      });
      return sort.dir === "asc" ? comparison : -comparison;
    });
  }, [directoryUsers, search, sort]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / USERS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedUsers = filteredUsers.slice(
    (safePage - 1) * USERS_PER_PAGE,
    safePage * USERS_PER_PAGE,
  );
  const startEntry =
    filteredUsers.length === 0 ? 0 : (safePage - 1) * USERS_PER_PAGE + 1;
  const endEntry = Math.min(safePage * USERS_PER_PAGE, filteredUsers.length);

  const selectSort = (key: UserSortKey) => {
    onSortChange(
      sort.key === key
        ? { key, dir: sort.dir === "asc" ? "desc" : "asc" }
        : { key, dir: "asc" },
    );
    setSortOpen(false);
  };

  const confirmDeactivate = async () => {
    if (!deactivateTarget) return;
    const target = deactivateTarget;
    setDeactivating(true);
    try {
      await adminApi.setUserStatus(target.id, "INACTIVE");
      toast.success("User status updated to INACTIVE.");
      onLocalPatch(target.id, { status: "INACTIVE" });
      setDeactivateTarget(null);
      await onReload(true);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to update status"));
      setDeactivateTarget(null);
    } finally {
      setDeactivating(false);
    }
  };

  const activateUser = async (target: AdminUser) => {
    setActionLoading(target.id);
    try {
      const department =
        target.department || getDefaultDepartment(target.role?.name) || undefined;
      await adminApi.setUserStatus(target.id, "ACTIVE", department);
      toast.success("User status updated to ACTIVE.");
      onLocalPatch(target.id, { status: "ACTIVE" });
      await onReload(true);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to update status"));
    } finally {
      setActionLoading(null);
    }
  };

  const approveUser = async (target: AdminUser) => {
    const explicitDepartment = selectedDepartments[target.id];
    const defaultDepartment = getDefaultDepartment(target.role?.name);
    if (!explicitDepartment && !defaultDepartment) {
      toast.error("Please select a department before approving.");
      return;
    }
    const department = explicitDepartment || target.department || defaultDepartment || undefined;
    setActionLoading(target.id);
    try {
      await adminApi.setUserStatus(target.id, "ACTIVE", department);
      toast.success("User status updated to ACTIVE.");
      onLocalPatch(target.id, { status: "ACTIVE" });
      setSelectedDepartments((prev) => {
        if (!(target.id in prev)) return prev;
        const next = { ...prev };
        delete next[target.id];
        return next;
      });
      await onReload(true);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to update status"));
    } finally {
      setActionLoading(null);
    }
  };

  const confirmReject = async () => {
    if (!rejectTarget) return;
    const target = rejectTarget;
    setRejecting(true);
    try {
      await adminApi.setUserStatus(target.id, "REJECTED");
      toast.success("User status updated to REJECTED.");
      onLocalPatch(target.id, { status: "REJECTED" });
      setRejectTarget(null);
      await onReload(true);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to update status"));
      setRejectTarget(null);
    } finally {
      setRejecting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleting(true);
    try {
      await adminApi.deleteUser(target.id);
      toast.success("User and all associated profile records deleted successfully!");
      onLocalRemove(target.id);
      setDeleteTarget(null);
      await onReload(true);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to delete user"));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  if (loading && directoryUsers.length === 0) {
    return <AdminLoading label="Loading administration data..." />;
  }

  return (
    <View>
      {error ? <AdminNotice message={error} onRetry={onRetry} /> : null}

      <View style={styles.searchWrap}>
        <MaterialIcons name="search" size={17} color={ADMIN.dim} />
        <TextInput
          value={search}
          onChangeText={(value) => {
            onSearchChange(value);
            setCurrentPage(1);
          }}
          placeholder={
            mode === "active"
              ? "Search users by name, email..."
              : mode === "approvals"
                ? "Search pending approvals by name, email..."
                : "Search deactivated users by name, email..."
          }
          placeholderTextColor={ADMIN.dim}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.searchInput}
        />
        {search ? (
          <TouchableOpacity
            onPress={() => {
              onSearchChange("");
              setCurrentPage(1);
            }}
            hitSlop={8}
          >
            <MaterialIcons name="close" size={17} color={ADMIN.dim} />
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.sortRow}>
        <TouchableOpacity style={styles.sortButton} onPress={() => setSortOpen(true)}>
          <MaterialIcons name="sort" size={15} color={ADMIN.muted} />
          <Text style={styles.sortButtonText}>
            Sort: {SORT_OPTIONS.find((option) => option.key === sort.key)?.label}{" "}
            {sort.dir === "asc" ? "↑" : "↓"}
          </Text>
          <MaterialIcons name="expand-more" size={17} color={ADMIN.dim} />
        </TouchableOpacity>
        <Text style={styles.countText}>{filteredUsers.length} entries</Text>
      </View>

      {filteredUsers.length === 0 ? (
        <AdminEmpty
          icon="check-circle-outline"
          title="No entries found"
          message="There are no matches for your query in this section."
        />
      ) : (
        <>
          {paginatedUsers.map((person) => {
            const displayName = person.name || person.username || "Unnamed";
            const canResetPassword =
              person.status === "ACTIVE" && person.createdById === currentUserId;
            const departmentValue =
              selectedDepartments[person.id] ||
              getDefaultDepartment(person.role?.name) ||
              "";
            const departmentOptions = getDepartmentChoices(person.role?.name).map(
              (department) => ({ label: department, value: department }),
            );
            const busy = actionLoading === person.id;
            return (
              <View key={person.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{displayName.charAt(0).toUpperCase()}</Text>
                  </View>
                  <Text style={styles.name}>{displayName}</Text>
                </View>

                <DetailRow label="Username">
                  <Text style={styles.value}>
                    {person.username ? `@${person.username}` : "—"}
                  </Text>
                </DetailRow>
                <DetailRow label="Email">
                  <Text style={styles.value}>{person.email || "—"}</Text>
                </DetailRow>
                <DetailRow label="Mobile">
                  <Text style={styles.value}>{person.mobile || "—"}</Text>
                </DetailRow>
                <DetailRow label="Role">
                  <View style={styles.roleChip}>
                    <Text style={styles.roleChipText}>{formatRoleLabel(person.role)}</Text>
                  </View>
                </DetailRow>
                <DetailRow label="Status">
                  <AdminBadge
                    label={person.status}
                    tone={
                      person.status === "ACTIVE"
                        ? "emerald"
                        : person.status === "PENDING"
                          ? "amber"
                          : "rose"
                    }
                  />
                </DetailRow>

                <View style={styles.actionsBlock}>
                  <Text style={styles.actionsLabel}>Actions</Text>
                  <View style={styles.actions}>
                    {mode === "approvals" ? (
                      <>
                        <View style={styles.departmentControl}>
                          <AdminSelect
                            label="Department"
                            value={departmentValue}
                            options={departmentOptions}
                            onChange={(department) =>
                              setSelectedDepartments((prev) => ({
                                ...prev,
                                [person.id]: department,
                              }))
                            }
                            placeholder="Select Dept"
                            disabled={busy}
                          />
                        </View>
                        <AdminPill
                          label="Approve"
                          icon="how-to-reg"
                          tone="emerald"
                          loading={busy}
                          disabled={busy || rejecting}
                          onPress={() => void approveUser(person)}
                        />
                        <AdminPill
                          label="Reject"
                          icon="person-off"
                          tone="rose"
                          disabled={busy || rejecting}
                          onPress={() => setRejectTarget(person)}
                        />
                        {person.id !== currentUserId ? (
                          <>
                            <AdminPill
                              label="Edit Role"
                              icon="manage-accounts"
                              tone="teal"
                              disabled={busy || rejecting}
                              onPress={() => setEditRoleUser(person)}
                            />
                            <AdminPill
                              label="Delete"
                              icon="delete-outline"
                              tone="rose"
                              disabled={busy || rejecting}
                              onPress={() => setDeleteTarget(person)}
                            />
                          </>
                        ) : null}
                      </>
                    ) : (
                      <>
                        {mode === "active" ? (
                          <>
                            <AdminPill
                              label="Deactivate"
                              icon="person-off"
                              tone="slate"
                              disabled={busy}
                              onPress={() => setDeactivateTarget(person)}
                            />
                            {canResetPassword ? (
                              <AdminPill
                                label="Reset Password"
                                icon="key"
                                tone="amber"
                                disabled={busy}
                                onPress={() => setResetUser(person)}
                              />
                            ) : null}
                          </>
                        ) : (
                          <AdminPill
                            label="Activate"
                            icon="how-to-reg"
                            tone="emerald"
                            loading={busy}
                            disabled={busy}
                            onPress={() => void activateUser(person)}
                          />
                        )}
                        {person.id !== currentUserId ? (
                          <AdminPill
                            label="Reports To"
                            icon="account-tree"
                            tone="sky"
                            disabled={busy}
                            onPress={() => setReportsUser(person)}
                          />
                        ) : null}
                        <AdminPill
                          label="Edit Permissions"
                          icon="shield"
                          tone="slate"
                          disabled={busy}
                          onPress={() => setPermissionsUser(person)}
                        />
                        {person.id !== currentUserId ? (
                          <AdminPill
                            label="Edit Role"
                            icon="manage-accounts"
                            tone="teal"
                            disabled={busy}
                            onPress={() => setEditRoleUser(person)}
                          />
                        ) : null}
                        <AdminPill
                          label="Dashboard"
                          icon="dashboard"
                          tone="indigo"
                          disabled={busy}
                          onPress={() => setDashboardUser(person)}
                        />
                        {mode === "deactivated" && person.id !== currentUserId ? (
                          <AdminPill
                            label="Delete"
                            icon="delete-outline"
                            tone="rose"
                            disabled={busy}
                            onPress={() => setDeleteTarget(person)}
                          />
                        ) : null}
                      </>
                    )}
                  </View>
                </View>
              </View>
            );
          })}

          <View style={styles.pagination}>
            <Text style={styles.paginationText}>
              Showing {startEntry} to {endEntry} of {filteredUsers.length} entries
            </Text>
            {totalPages > 1 ? (
              <View style={styles.paginationControls}>
                <TouchableOpacity
                  disabled={safePage === 1}
                  onPress={() => setCurrentPage(Math.max(1, safePage - 1))}
                  style={[styles.pageButton, safePage === 1 && { opacity: 0.4 }]}
                >
                  <Text style={styles.pageButtonText}>Prev</Text>
                </TouchableOpacity>
                <Text style={styles.pageIndicator}>
                  Page {safePage} of {totalPages}
                </Text>
                <TouchableOpacity
                  disabled={safePage === totalPages}
                  onPress={() => setCurrentPage(Math.min(totalPages, safePage + 1))}
                  style={[styles.pageButton, safePage === totalPages && { opacity: 0.4 }]}
                >
                  <Text style={styles.pageButtonText}>Next</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        </>
      )}

      <AdminSheet
        visible={sortOpen}
        title="Sort Users"
        subtitle="Tap the active option again to reverse the order."
        icon="sort"
        onClose={() => setSortOpen(false)}
      >
        {SORT_OPTIONS.map((option) => {
          const active = sort.key === option.key;
          return (
            <TouchableOpacity
              key={option.key}
              style={styles.sortOption}
              onPress={() => selectSort(option.key)}
            >
              <Text style={[styles.sortOptionText, active && { color: ADMIN.mint }]}>
                {option.label}
              </Text>
              <Text style={styles.sortOptionDir}>
                {active ? (sort.dir === "asc" ? "Ascending ▲" : "Descending ▼") : "↕"}
              </Text>
            </TouchableOpacity>
          );
        })}
      </AdminSheet>

      <AdminConfirm
        visible={Boolean(deactivateTarget)}
        title="Deactivate User"
        message={`Deactivate ${deactivateTarget?.name || deactivateTarget?.username || "this user"}? They will lose access until reactivated.`}
        confirmText="Deactivate"
        danger
        loading={deactivating}
        onCancel={() => setDeactivateTarget(null)}
        onConfirm={confirmDeactivate}
      />

      <AdminConfirm
        visible={Boolean(rejectTarget)}
        title="Reject User"
        message={`Reject ${rejectTarget?.name || rejectTarget?.username || "this user"}'s registration request? They will not be able to sign in.`}
        confirmText="Reject"
        danger
        loading={rejecting}
        onCancel={() => setRejectTarget(null)}
        onConfirm={confirmReject}
      />

      <AdminConfirm
        visible={Boolean(deleteTarget)}
        title="Delete User Account"
        message={`Delete ${deleteTarget?.name || deleteTarget?.username || "this user"}? All corresponding profile records, goals, and evaluations will be permanently deleted. This action cannot be undone.`}
        confirmText="Delete"
        danger
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />

      <ReportsToModal
        user={reportsUser}
        users={users}
        onClose={() => setReportsUser(null)}
        onSaved={(userId, managerId) => {
          const manager = managerId
            ? users.find((candidate) => candidate.id === managerId) || null
            : null;
          onLocalPatch(userId, {
            managerId,
            manager: manager ? { id: manager.id, name: manager.name, role: manager.role } : null,
          });
        }}
      />

      <EditRoleModal
        user={editRoleUser}
        roles={roles}
        onClose={() => setEditRoleUser(null)}
        onUpdated={(updated) => {
          onLocalPatch(updated.id, {
            roleId: updated.roleId,
            role: updated.role,
            managerId: updated.managerId,
          });
        }}
      />

      <ResetPasswordModal user={resetUser} onClose={() => setResetUser(null)} />
      <UserPermissionsModal
        user={permissionsUser}
        onClose={() => setPermissionsUser(null)}
      />
      <DashboardConfigModal user={dashboardUser} onClose={() => setDashboardUser(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: ADMIN.border,
    backgroundColor: ADMIN.card,
    paddingHorizontal: 13,
    marginBottom: 10,
  },
  searchInput: { flex: 1, color: ADMIN.text, fontSize: 13, paddingVertical: 0 },
  sortRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  sortButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: ADMIN.border,
    backgroundColor: ADMIN.surface,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  sortButtonText: { color: ADMIN.textSoft, fontSize: 10.5, fontWeight: "800" },
  countText: { color: ADMIN.dim, fontSize: 10.5, fontWeight: "600" },
  card: {
    backgroundColor: ADMIN.card,
    borderWidth: 1,
    borderColor: ADMIN.border,
    borderRadius: 20,
    padding: 15,
    marginBottom: 13,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 13,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: ADMIN.divider,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,132,110,0.2)",
  },
  avatarText: { color: ADMIN.mint, fontSize: 16, fontWeight: "900" },
  name: { flex: 1, color: ADMIN.text, fontSize: 15, fontWeight: "800" },
  detailRow: { flexDirection: "row", alignItems: "flex-start", marginBottom: 9 },
  detailLabel: {
    width: 82,
    color: ADMIN.dim,
    fontSize: 9.5,
    fontWeight: "900",
    letterSpacing: 0.9,
    textTransform: "uppercase",
    paddingTop: 2,
  },
  value: { color: ADMIN.textSoft, fontSize: 12.5, lineHeight: 18 },
  roleChip: {
    alignSelf: "flex-start",
    borderRadius: 6,
    backgroundColor: ADMIN.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  roleChipText: {
    color: ADMIN.textSoft,
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  actionsBlock: {
    marginTop: 5,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: ADMIN.divider,
  },
  actionsLabel: {
    color: ADMIN.dim,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 0.9,
    textTransform: "uppercase",
    marginBottom: 8,
  },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 6 },
  departmentControl: { width: "100%", marginBottom: -8 },
  pagination: {
    borderTopWidth: 1,
    borderTopColor: ADMIN.border,
    paddingTop: 14,
    paddingBottom: 6,
    gap: 10,
  },
  paginationText: { color: ADMIN.muted, fontSize: 11.5, textAlign: "center" },
  paginationControls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  pageButton: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: ADMIN.borderStrong,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  pageButtonText: { color: ADMIN.textSoft, fontSize: 11, fontWeight: "700" },
  pageIndicator: { color: ADMIN.muted, fontSize: 11.5, fontWeight: "700" },
  sortOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: ADMIN.divider,
  },
  sortOptionText: { color: ADMIN.text, fontSize: 14, fontWeight: "600" },
  sortOptionDir: { color: ADMIN.dim, fontSize: 10.5, fontWeight: "700" },
});
