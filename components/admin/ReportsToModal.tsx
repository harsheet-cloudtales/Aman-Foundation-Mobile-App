import React, { useEffect, useMemo, useState } from "react";
import { useToast } from "@/context/ToastContext";
import { errorMessage } from "@/lib/format";
import { formatRoleLabel } from "@/lib/roles";
import { getManagerCandidates } from "@/lib/roleHierarchy";
import { adminApi, type AdminUser } from "@/lib/services/admin";
import {
  AdminButton,
  AdminNotice,
  AdminSelect,
  AdminSheet,
  type AdminOption,
} from "./AdminUI";

export function ReportsToModal({
  user,
  users,
  onClose,
  onSaved,
}: {
  user: AdminUser | null;
  users: AdminUser[];
  onClose: () => void;
  onSaved: (userId: string, managerId: string | null) => void;
}) {
  const toast = useToast();
  const [managerId, setManagerId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setManagerId(user.managerId || "");
    setError(null);
  }, [user]);

  const managerChoices = useMemo(
    () =>
      user
        ? getManagerCandidates(users, user.role, { excludeUserId: user.id })
        : [],
    [users, user],
  );

  const currentManager = user?.managerId
    ? users.find((candidate) => candidate.id === user.managerId) || user.manager || null
    : null;
  const currentManagerMissing =
    Boolean(currentManager) &&
    !managerChoices.some((manager) => manager.id === currentManager?.id);

  const options: AdminOption[] = [
    { value: "", label: "No manager / top level" },
    ...(currentManagerMissing && currentManager
      ? [
          {
            value: currentManager.id,
            label: `${currentManager.name || "Unnamed"} (${formatRoleLabel(currentManager.role)}) — current`,
          },
        ]
      : []),
    ...managerChoices.map((manager) => ({
      value: manager.id,
      label: `${manager.name || manager.username || "Unnamed"} (${formatRoleLabel(manager.role)})`,
    })),
  ];

  const save = async () => {
    if (!user) return;
    setSaving(true);
    setError(null);
    try {
      await adminApi.updateUser(user.id, { managerId: managerId || null });
      toast.success("Reporting line updated.");
      onSaved(user.id, managerId || null);
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Failed to update reporting line"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminSheet
      visible={Boolean(user)}
      title="Reports To"
      subtitle={`Choose the manager for ${user?.name || user?.username || "this user"}.`}
      icon="account-tree"
      onClose={onClose}
      footer={
        <>
          <AdminButton title="Cancel" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
          <AdminButton
            title="Save"
            icon="save"
            onPress={save}
            loading={saving}
            style={{ flex: 1 }}
          />
        </>
      }
    >
      {error ? <AdminNotice message={error} /> : null}
      <AdminSelect
        label="Manager"
        value={managerId}
        options={options}
        onChange={setManagerId}
        placeholder="Select a manager"
        searchable
        hint={`Only roles senior to ${formatRoleLabel(user?.role)} are listed.`}
      />
    </AdminSheet>
  );
}
