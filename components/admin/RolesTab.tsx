import { MaterialIcons } from "@expo/vector-icons";
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useToast } from "@/context/ToastContext";
import { errorMessage } from "@/lib/format";
import { formatRoleLabel } from "@/lib/roles";
import { getRoleRank } from "@/lib/roleHierarchy";
import { adminApi, type AdminRole } from "@/lib/services/admin";
import { ADMIN } from "./theme";
import {
  AdminConfirm,
  AdminEmpty,
  AdminLoading,
  AdminNotice,
  AdminPill,
} from "./AdminUI";
import { DashboardConfigModal } from "./DashboardConfigModal";
import { RolePermissionsModal } from "./RolePermissionsModal";

export function RolesTab({
  roles,
  loading,
  error,
  onRetry,
  onEditRole,
  onRoleDeleted,
  onReload,
}: {
  roles: AdminRole[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onEditRole: (role: AdminRole) => void;
  onRoleDeleted: (roleId: string) => void;
  onReload: (silent?: boolean) => Promise<void>;
}) {
  const toast = useToast();
  const [permissionsRole, setPermissionsRole] = useState<AdminRole | null>(null);
  const [dashboardRole, setDashboardRole] = useState<AdminRole | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminRole | null>(null);
  const [deleting, setDeleting] = useState(false);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleting(true);
    try {
      await adminApi.deleteRole(target.id);
      toast.success("Role deleted successfully!");
      onRoleDeleted(target.id);
      setDeleteTarget(null);
      await onReload(true);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to delete role"));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  if (loading && roles.length === 0) {
    return <AdminLoading label="Loading roles..." />;
  }

  return (
    <View>
      {error ? <AdminNotice message={error} onRetry={onRetry} /> : null}

      {roles.length === 0 ? (
        <AdminEmpty
          icon="shield"
          title="No roles found"
          message="Add a role to get started."
        />
      ) : (
        roles.map((role) => {
          const isAdmin = role.name === "ADMIN";
          return (
            <View key={role.id} style={styles.card}>
              <View style={styles.cardTop}>
                <View style={styles.shieldIcon}>
                  <MaterialIcons name="shield" size={20} color={ADMIN.mint} />
                </View>
                <View style={styles.chips}>
                  <View style={styles.rankChip}>
                    <Text style={styles.rankChipText}>Rank {getRoleRank(role)}</Text>
                  </View>
                  <View
                    style={[
                      styles.visibilityChip,
                      role.displayInRegister ? styles.visibleChip : styles.hiddenChip,
                    ]}
                  >
                    <Text
                      style={[
                        styles.visibilityChipText,
                        { color: role.displayInRegister ? ADMIN.mint : ADMIN.muted },
                      ]}
                    >
                      {role.displayInRegister ? "Register Visible" : "Hidden Role"}
                    </Text>
                  </View>
                </View>
              </View>

              <Text style={styles.title}>{formatRoleLabel(role)}</Text>
              <Text style={styles.description}>
                {role.description || "Provides default capability profile inside system apps."}
              </Text>

              <View style={styles.actions}>
                <AdminPill
                  label="Edit"
                  icon="edit"
                  tone="sky"
                  onPress={() => onEditRole(role)}
                />
                <AdminPill
                  label="Dashboard"
                  icon="dashboard"
                  tone="indigo"
                  onPress={() => setDashboardRole(role)}
                />
                {!isAdmin ? (
                  <>
                    <AdminPill
                      label="Permissions"
                      icon="security"
                      tone="emerald"
                      onPress={() => setPermissionsRole(role)}
                    />
                    <AdminPill
                      label="Delete"
                      icon="delete-outline"
                      tone="rose"
                      onPress={() => setDeleteTarget(role)}
                    />
                  </>
                ) : null}
              </View>
            </View>
          );
        })
      )}

      <AdminConfirm
        visible={Boolean(deleteTarget)}
        title="Delete Role"
        message={`Delete "${deleteTarget ? formatRoleLabel(deleteTarget) : ""}"? This action is permanent and cannot be undone.`}
        confirmText="Delete"
        danger
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />

      <RolePermissionsModal
        role={permissionsRole}
        onClose={() => setPermissionsRole(null)}
      />
      <DashboardConfigModal
        role={dashboardRole}
        onClose={() => setDashboardRole(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: ADMIN.card,
    borderWidth: 1,
    borderColor: ADMIN.border,
    borderRadius: 22,
    padding: 17,
    marginBottom: 14,
    shadowColor: "#0f172a",
    shadowOpacity: 0.03,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 14,
  },
  shieldIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(4,120,87,0.09)",
  },
  chips: { flex: 1, flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 6 },
  rankChip: {
    borderRadius: 5,
    backgroundColor: ADMIN.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  rankChipText: {
    color: ADMIN.muted,
    fontSize: 8.5,
    fontWeight: "800",
    letterSpacing: 0.7,
    textTransform: "uppercase",
  },
  visibilityChip: { borderRadius: 5, paddingHorizontal: 8, paddingVertical: 4 },
  visibleChip: { backgroundColor: "rgba(4,120,87,0.08)" },
  hiddenChip: { backgroundColor: ADMIN.surfaceMuted },
  visibilityChipText: {
    fontSize: 8.5,
    fontWeight: "900",
    letterSpacing: 0.7,
    textTransform: "uppercase",
  },
  title: { color: ADMIN.text, fontSize: 16, fontWeight: "900" },
  description: { color: ADMIN.dim, fontSize: 12, lineHeight: 18, marginTop: 6 },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: ADMIN.divider,
  },
});
