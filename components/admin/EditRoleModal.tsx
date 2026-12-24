import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useToast } from "@/context/ToastContext";
import { errorMessage } from "@/lib/format";
import { formatRoleLabel } from "@/lib/roles";
import { adminApi, type AdminRole, type AdminUser } from "@/lib/services/admin";
import { ADMIN } from "./theme";
import {
  AdminButton,
  AdminNotice,
  AdminSelect,
  AdminSheet,
  type AdminOption,
} from "./AdminUI";

export function EditRoleModal({
  user,
  roles,
  onClose,
  onUpdated,
}: {
  user: AdminUser | null;
  roles: AdminRole[];
  onClose: () => void;
  onUpdated: (user: AdminUser) => void;
}) {
  const toast = useToast();
  const [roleId, setRoleId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setRoleId(user.roleId || user.role?.id || "");
    setError(null);
  }, [user]);

  const selectedRole = useMemo(
    () => roles.find((role) => role.id === roleId),
    [roles, roleId],
  );
  const currentRole = user?.roleId || user?.role?.id || "";
  const currentRoleObj =
    user?.role || roles.find((role) => role.id === currentRole) || null;
  const isPromotingToAdmin =
    selectedRole?.name === "ADMIN" && currentRoleObj?.name !== "ADMIN";

  const roleOptions: AdminOption[] = roles.map((role) => ({
    value: role.id,
    label: formatRoleLabel(role),
  }));

  const save = async () => {
    if (!user) return;
    if (!roleId) {
      setError("Please select a role");
      return;
    }
    if (roleId === currentRole) {
      onClose();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const response = await adminApi.setUserRole(user.id, roleId);
      toast.success("User role updated successfully!");
      onUpdated(response.data || { ...user, roleId, role: selectedRole || user.role });
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Failed to update role"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminSheet
      visible={Boolean(user)}
      title="Edit Role"
      subtitle={user?.name || user?.username || undefined}
      icon="manage-accounts"
      onClose={onClose}
      footer={
        <>
          <AdminButton title="Cancel" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
          <AdminButton
            title="Save Role"
            icon="save"
            onPress={save}
            loading={saving}
            style={{ flex: 1 }}
          />
        </>
      }
    >
      {error ? <AdminNotice message={error} /> : null}

      <View style={{ marginBottom: 14 }}>
        <Text style={styles.label}>Current Role</Text>
        <View style={styles.currentRole}>
          <Text style={styles.currentRoleText}>{formatRoleLabel(currentRoleObj)}</Text>
        </View>
      </View>

      <AdminSelect
        label="New Role"
        value={roleId}
        options={roleOptions}
        onChange={setRoleId}
        placeholder="Select a role"
        searchable
      />

      <View style={styles.warning}>
        <Text style={styles.warningText}>
          Changing the role updates this user&apos;s access rights immediately.
          {isPromotingToAdmin
            ? " They will receive full Executive Director access to every section."
            : ""}
        </Text>
      </View>
    </AdminSheet>
  );
}

const styles = StyleSheet.create({
  label: {
    color: ADMIN.muted,
    fontSize: 10.5,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
    marginBottom: 7,
  },
  currentRole: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: ADMIN.border,
    borderRadius: 10,
    backgroundColor: ADMIN.surface,
    paddingHorizontal: 12,
    justifyContent: "center",
  },
  currentRoleText: { color: ADMIN.text, fontSize: 14, fontWeight: "700" },
  warning: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(245,158,11,0.25)",
    backgroundColor: "rgba(245,158,11,0.10)",
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  warningText: { color: ADMIN.amber, fontSize: 12, fontWeight: "600", lineHeight: 18 },
});
