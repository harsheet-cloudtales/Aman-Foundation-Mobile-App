import React, { useEffect, useState } from "react";
import { useToast } from "@/context/ToastContext";
import { errorMessage } from "@/lib/format";
import { adminApi, type AdminUser } from "@/lib/services/admin";
import { AdminButton, AdminField, AdminNotice, AdminSheet } from "./AdminUI";

export function ResetPasswordModal({
  user,
  onClose,
}: {
  user: AdminUser | null;
  onClose: () => void;
}) {
  const toast = useToast();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setNewPassword("");
    setConfirmPassword("");
    setError(null);
  }, [user]);

  const save = async () => {
    if (!user) return;
    if (!newPassword || newPassword.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await adminApi.resetUserPassword(user.id, newPassword);
      toast.success("Password reset successfully!");
      setNewPassword("");
      setConfirmPassword("");
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Failed to reset password"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminSheet
      visible={Boolean(user)}
      title="Reset Password"
      subtitle={user?.email || undefined}
      icon="key"
      onClose={onClose}
      footer={
        <>
          <AdminButton title="Cancel" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
          <AdminButton
            title="Reset Password"
            icon="save"
            onPress={save}
            loading={saving}
            style={{ flex: 1.3 }}
          />
        </>
      }
    >
      {error ? <AdminNotice message={error} /> : null}
      <AdminField
        label="New Password"
        placeholder="Minimum 8 characters"
        secureTextEntry
        value={newPassword}
        onChangeText={setNewPassword}
      />
      <AdminField
        label="Confirm Password"
        placeholder="Re-enter new password"
        secureTextEntry
        value={confirmPassword}
        onChangeText={setConfirmPassword}
      />
    </AdminSheet>
  );
}
