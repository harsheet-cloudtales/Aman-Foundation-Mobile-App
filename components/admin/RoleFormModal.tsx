import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useToast } from "@/context/ToastContext";
import { errorMessage } from "@/lib/format";
import { formatRoleLabel } from "@/lib/roles";
import { getRoleRank } from "@/lib/roleHierarchy";
import { adminApi, type AdminRole } from "@/lib/services/admin";
import { ADMIN } from "./theme";
import {
  AdminButton,
  AdminField,
  AdminNotice,
  AdminSheet,
  AdminSwitch,
} from "./AdminUI";

export function RoleFormModal({
  visible,
  role,
  onClose,
  onSaved,
}: {
  visible: boolean;
  role: AdminRole | null;
  onClose: () => void;
  onSaved: (role: AdminRole) => void;
}) {
  const toast = useToast();
  const isEditing = Boolean(role?.id);
  const [displayName, setDisplayName] = useState("");
  const [description, setDescription] = useState("");
  const [rank, setRank] = useState("10");
  const [displayInRegister, setDisplayInRegister] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setDisplayName(role ? formatRoleLabel(role) : "");
    setDescription(role?.description || "");
    setRank(String(getRoleRank(role) ?? 10));
    setDisplayInRegister(role?.displayInRegister ?? true);
    setError(null);
  }, [visible, role]);

  const save = async () => {
    if (!displayName.trim()) {
      setError("Role name is required");
      return;
    }
    const rankValue = Number(rank);
    if (!Number.isInteger(rankValue) || rankValue < 0) {
      setError("Seniority must be a whole number of 0 or higher");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        displayName: displayName.trim(),
        description: description.trim(),
        rank: rankValue,
        displayInRegister,
      };
      const response = isEditing && role
        ? await adminApi.updateRole(role.id, payload)
        : await adminApi.createRole(payload);
      toast.success(isEditing ? "Role updated successfully!" : "Role created successfully!");
      if (response.data) onSaved(response.data);
      onClose();
    } catch (err) {
      setError(
        errorMessage(
          err,
          isEditing ? "Failed to update role" : "Failed to create role",
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminSheet
      visible={visible}
      title={isEditing ? "Edit Role" : "Create Custom Role"}
      subtitle={isEditing ? "Update role details" : "Add System Authority"}
      icon="shield"
      onClose={onClose}
      footer={
        <>
          <AdminButton title="Cancel" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
          <AdminButton
            title={isEditing ? "Save Changes" : "Save Role"}
            icon="save"
            onPress={save}
            loading={saving}
            style={{ flex: 1.2 }}
          />
        </>
      }
    >
      {error ? <AdminNotice message={error} /> : null}

      <AdminField
        label="Role Name"
        required
        placeholder="e.g. CEO"
        maxLength={80}
        value={displayName}
        onChangeText={setDisplayName}
        hint="Shown exactly as typed across the app."
      />

      <AdminField
        label="Description"
        placeholder="Enter brief description"
        multiline
        value={description}
        onChangeText={setDescription}
      />

      <AdminField
        label="Reporting Seniority"
        placeholder="10"
        keyboardType="number-pad"
        value={rank}
        onChangeText={(value) => setRank(value.replace(/[^0-9]/g, ""))}
        hint="Higher number = more senior. Only roles with a higher seniority appear in Reports To."
      />

      <View style={styles.toggleRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.toggleTitle}>Display in Registration</Text>
          <Text style={styles.toggleHint}>Let users select this role on register page</Text>
        </View>
        <AdminSwitch
          value={displayInRegister}
          onChange={setDisplayInRegister}
          label="Toggle register visibility"
        />
      </View>
    </AdminSheet>
  );
}

const styles = StyleSheet.create({
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: ADMIN.divider,
  },
  toggleTitle: { color: ADMIN.text, fontSize: 13.5, fontWeight: "800" },
  toggleHint: { color: ADMIN.muted, fontSize: 11.5, lineHeight: 16, marginTop: 2 },
});
