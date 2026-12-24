import React, { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { useToast } from "@/context/ToastContext";
import { ADMIN } from "./theme";
import {
  getDefaultDepartment,
  getSuggestedDepartments,
  DEPARTMENTS,
} from "@/lib/organization";
import { formatRoleLabel } from "@/lib/roles";
import { getManagerCandidates } from "@/lib/roleHierarchy";
import { adminApi, type AdminRole, type AdminUser } from "@/lib/services/admin";
import { errorMessage } from "@/lib/format";
import {
  firstError,
  toMobileInput,
  toPersonNameInput,
  validateEmail,
  validateMobile,
  validatePassword,
  validatePersonName,
  validateRequired,
} from "@/lib/validation";
import {
  AdminButton,
  AdminField,
  AdminNotice,
  AdminSelect,
  AdminSheet,
  type AdminOption,
} from "./AdminUI";

const EMPTY_FORM = {
  name: "",
  email: "",
  mobile: "",
  password: "",
  roleId: "",
  managerId: "",
  department: "",
};

export function CreateUserModal({
  visible,
  roles,
  users,
  onClose,
  onCreated,
}: {
  visible: boolean;
  roles: AdminRole[];
  users: AdminUser[];
  onClose: () => void;
  onCreated: (user: AdminUser) => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [managers, setManagers] = useState<AdminUser[]>(users);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setForm(EMPTY_FORM);
    setError(null);
    setManagers(users);
    let cancelled = false;
    adminApi
      .users()
      .then((response) => {
        if (!cancelled) setManagers(response.data || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // Refresh the manager directory each time the modal opens, as the web does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Never offer the Executive Director role in direct user provisioning.
  const assignableRoles = useMemo(
    () => roles.filter((role) => role.name !== "ADMIN"),
    [roles],
  );
  const selectedRole = roles.find((role) => role.id === form.roleId);
  const managerChoices = useMemo(
    () => getManagerCandidates(managers, selectedRole),
    [managers, selectedRole],
  );

  const roleOptions: AdminOption[] = assignableRoles.map((role) => ({
    value: role.id,
    label: formatRoleLabel(role),
  }));

  const managerOptions: AdminOption[] = managerChoices.map((manager) => ({
    value: manager.id,
    label: `${manager.name || manager.username || "Unnamed"} (${formatRoleLabel(manager.role)})`,
  }));

  const suggested = getSuggestedDepartments(selectedRole?.name);
  const otherDepartments = DEPARTMENTS.filter((dept) => !suggested.includes(dept));
  const departmentOptions: AdminOption[] = [
    ...suggested.map((dept) => ({
      value: dept,
      label: dept,
      section: "Suggested for this role",
    })),
    ...otherDepartments.map((dept) => ({
      value: dept,
      label: dept,
      section: suggested.length ? "All departments" : "Departments",
    })),
  ];

  const updateRole = (roleId: string) => {
    const nextRole = roles.find((role) => role.id === roleId);
    setForm((prev) => ({
      ...prev,
      roleId,
      managerId: "",
      department: getDefaultDepartment(nextRole?.name),
    }));
  };

  const submit = async () => {
    if (!form.roleId) {
      setError("Role is required");
      return;
    }
    const validationMessage = firstError([
      validatePersonName(form.name, { required: true }),
      validateEmail(form.email, { required: true }),
      validateMobile(form.mobile, { required: true }),
      validatePassword(form.password, { required: true }),
      validateRequired(form.department, "Department"),
    ]);
    if (validationMessage) {
      setError(validationMessage);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const response = await adminApi.createUser({
        name: form.name.trim(),
        email: form.email.trim(),
        mobile: form.mobile.trim(),
        password: form.password,
        roleId: form.roleId,
        department: form.department,
        managerId: form.managerId || null,
      });
      toast.success("User created successfully!");
      if (response.data) onCreated(response.data);
      setForm(EMPTY_FORM);
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Failed to create user"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminSheet
      visible={visible}
      title="Create User"
      subtitle="Admin Provisioning"
      icon="person-add"
      onClose={onClose}
      footer={
        <>
          <AdminButton title="Cancel" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
          <AdminButton
            title="Create User"
            icon="save"
            onPress={submit}
            loading={saving}
            style={{ flex: 1 }}
          />
        </>
      }
    >
      {error ? <AdminNotice message={error} /> : null}

      <AdminField
        label="Full Name"
        required
        placeholder="e.g. Priya Sharma"
        maxLength={60}
        value={form.name}
        onChangeText={(value) => setForm({ ...form, name: toPersonNameInput(value) })}
      />
      <AdminField
        label="Email Address"
        required
        placeholder="user@example.com"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        value={form.email}
        onChangeText={(email) => setForm({ ...form, email })}
      />
      <AdminField
        label="Mobile"
        required
        placeholder="e.g. 9876543210"
        keyboardType="number-pad"
        maxLength={10}
        value={form.mobile}
        onChangeText={(mobile) => setForm({ ...form, mobile: toMobileInput(mobile) })}
        hint="10 digits, numbers only (no +91)."
      />
      <AdminField
        label="Password"
        required
        placeholder="Minimum 8 characters"
        secureTextEntry
        value={form.password}
        onChangeText={(password) => setForm({ ...form, password })}
        hint="Share this password with the user; they can change it later."
      />

      <AdminSelect
        label="Role"
        required
        value={form.roleId}
        options={roleOptions}
        onChange={updateRole}
        placeholder="Select a role"
        searchable
      />

      <AdminSelect
        label="Reports To"
        value={form.managerId}
        options={managerOptions}
        onChange={(managerId) => setForm({ ...form, managerId })}
        placeholder={form.roleId ? "No manager / top level" : "Select a role first"}
        disabled={!form.roleId}
        searchable
        hint="Only roles senior to the selected role are listed."
      />

      <AdminSelect
        label="Department"
        required
        value={form.department}
        options={departmentOptions}
        onChange={(department) => setForm({ ...form, department })}
        placeholder="Select a department"
        disabled={!form.roleId}
        searchable={departmentOptions.length > 8}
      />

      <View style={{ height: 4, backgroundColor: ADMIN.divider, marginTop: 2 }} />
    </AdminSheet>
  );
}
