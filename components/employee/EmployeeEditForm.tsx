import { Avatar } from "@/components/ui/Avatar";
import {
  FormSection,
  WebDateField,
  WebReadOnlyField,
  WebSelectField,
  WebTextField,
} from "@/components/ui/FormFields";
import { ErrorNotice } from "@/components/ui/kit";
import { WebModal } from "@/components/ui/WebModal";
import { useToast } from "@/context/ToastContext";
import { errorMessage, toIsoDateOnly } from "@/lib/format";
import {
  buildEmployeeForm,
  buildEmployeeUpdatePayload,
  validateEmployeeForm,
  type EmployeeFormState,
} from "@/lib/employeeProfile";
import { getDistrictsForState, INDIA_STATES, withCurrentOption } from "@/lib/indiaLocations";
import { getDepartmentOptions, QUALIFICATIONS } from "@/lib/organization";
import { getManagerCandidates } from "@/lib/roleHierarchy";
import { formatRoleLabel } from "@/lib/roles";
import { employeesApi, type EmployeeDetail, type EmployeeListUser } from "@/lib/services/employees";
import {
  toAadhaarInput,
  toBankAccountInput,
  toIfscInput,
  toMobileInput,
  toPanInput,
  toPersonNameInput,
  toVoterIdInput,
} from "@/lib/validation";
import * as ImagePicker from "expo-image-picker";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";

type FieldErrors = Partial<Record<keyof EmployeeFormState, string>>;

/**
 * Full employee editor, matching the web page's inline edit form at
 * aman_foundation/src/app/hr/[id]/page.js.
 */
export function EmployeeEditForm({
  visible,
  employee,
  managers,
  isAdmin,
  canManageExit,
  onClose,
  onSaved,
  onEmployeePatched,
}: {
  visible: boolean;
  employee: EmployeeDetail;
  managers: EmployeeListUser[];
  isAdmin: boolean;
  /** True when the signed-in user is ADMIN or HR (not the target's role). */
  canManageExit: boolean;
  onClose: () => void;
  onSaved: (updates: Partial<EmployeeDetail>) => void;
  onEmployeePatched: (updates: Partial<EmployeeDetail>) => void;
}) {
  const toast = useToast();
  const todayIso = toIsoDateOnly(new Date());

  const [form, setForm] = useState<EmployeeFormState>(() => buildEmployeeForm(employee));
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const wasVisible = useRef(false);

  useEffect(() => {
    if (visible && !wasVisible.current) {
      setForm(buildEmployeeForm(employee));
      setFieldErrors({});
      setSubmitError(null);
      setSaving(false);
      setUploading(false);
    }
    wasVisible.current = visible;
  }, [visible, employee]);

  const setField = (field: keyof EmployeeFormState, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const initials = (employee.name || employee.username || "U")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .substring(0, 2);

  const departmentOptions = useMemo(() => {
    const { suggested, others } = getDepartmentOptions(employee.role?.name, form.department);
    return [...suggested, ...others].map((value) => ({ value, label: value }));
  }, [employee.role?.name, form.department]);

  const managerCandidates = useMemo(
    () =>
      getManagerCandidates(managers, employee.role, {
        excludeUserId: employee.id,
      }),
    [managers, employee.role, employee.id],
  );

  const managerOptions = useMemo(() => {
    const options = [{ value: "", label: "No manager / top level" }];
    if (
      employee.manager &&
      !managerCandidates.some((manager) => manager.id === employee.manager?.id)
    ) {
      options.push({
        value: employee.manager.id,
        label: `${employee.manager.name} (${formatRoleLabel(employee.manager.role)}) — current`,
      });
    }
    managerCandidates.forEach((manager) => {
      options.push({
        value: manager.id,
        label: `${manager.name || "Unnamed"} (${formatRoleLabel(manager.role)})`,
      });
    });
    return options;
  }, [employee.manager, managerCandidates]);

  const stateOptions = useMemo(
    () =>
      withCurrentOption(
        INDIA_STATES.map((state) => state.name),
        form.state,
      ).map((value) => ({ value, label: value })),
    [form.state],
  );

  const districtOptions = useMemo(
    () =>
      withCurrentOption(
        getDistrictsForState(form.state),
        form.district,
      ).map((value) => ({ value, label: value })),
    [form.state, form.district],
  );

  const handleAvatarChange = async () => {
    if (uploading) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      toast.error("Library access is needed to upload a photo.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (result.canceled || !result.assets?.length) return;
    const asset = result.assets[0];

    setUploading(true);
    try {
      const body = new FormData();
      body.append("avatar", {
        uri: asset.uri,
        name: asset.fileName || `avatar-${Date.now()}.jpg`,
        type: asset.mimeType || "image/jpeg",
      } as unknown as Blob);
      const json = await employeesApi.uploadAvatar(employee.id, body);
      if (!json.success || !json.data?.avatar) {
        throw new Error(json.error || "Failed to upload photo");
      }
      onEmployeePatched({ avatar: json.data.avatar });
      toast.success("Photo updated");
    } catch (err) {
      toast.error(errorMessage(err, "Error uploading photo"));
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    if (saving) return;
    const validation = validateEmployeeForm(form, { canManageExit });
    setFieldErrors(validation.fieldErrors);
    if (validation.firstError) {
      setSubmitError(validation.firstError);
      return;
    }

    setSaving(true);
    setSubmitError(null);
    try {
      const payload = buildEmployeeUpdatePayload(form, {
        canManageExit,
        isAdmin,
      });
      const response = await employeesApi.update(employee.id, payload);
      if (!response.success) throw new Error("Failed to update profile");
      onSaved(response.data || {});
      toast.success("Profile updated successfully");
    } catch (err) {
      setSubmitError(errorMessage(err, "Error updating profile"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <WebModal
      visible={visible}
      title="Edit Employee"
      subtitle={employee.name || employee.username || undefined}
      icon="edit"
      onClose={() => {
        if (!saving) onClose();
      }}
      maxHeightRatio={0.96}
      footer={
        <View style={{ gap: 8 }}>
          {submitError ? <ErrorNotice message={submitError} /> : null}
          <TouchableOpacity
            activeOpacity={0.8}
            disabled={saving}
            onPress={() => void handleSave()}
            style={[styles.primaryButton, saving && { opacity: 0.6 }]}
          >
            {saving ? <ActivityIndicator size="small" color="#ffffff" /> : null}
            <Text style={styles.primaryButtonText}>
              {saving ? "Saving..." : "Save Changes"}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.75}
            disabled={saving}
            onPress={onClose}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      }
    >
      <FormSection title="Profile Photo">
        <View style={styles.photoRow}>
          <View style={styles.photoFrame}>
            <Avatar
              src={employee.avatar}
              name={employee.name || employee.username || initials}
              fallback={initials}
              size={68}
              backgroundColor="#e7e8e9"
              color="#3d4945"
            />
          </View>
          <TouchableOpacity
            activeOpacity={0.75}
            disabled={uploading}
            onPress={() => void handleAvatarChange()}
            style={[styles.uploadButton, uploading && { opacity: 0.6 }]}
          >
            <Text style={styles.uploadButtonText}>
              {uploading ? "Uploading..." : "Upload Photo"}
            </Text>
          </TouchableOpacity>
        </View>
      </FormSection>

      <FormSection title="Employment">
        <WebTextField
          label="Full Name"
          required
          value={form.name}
          onChangeText={(value) => setField("name", toPersonNameInput(value))}
          maxLength={60}
          autoCapitalize="words"
          error={fieldErrors.name}
        />
        <WebTextField
          label="Email"
          required
          value={form.email}
          onChangeText={(value) => setField("email", value)}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          error={fieldErrors.email}
        />
        <WebTextField
          label="Mobile / Phone"
          required
          value={form.mobile}
          onChangeText={(value) => setField("mobile", toMobileInput(value))}
          keyboardType="number-pad"
          maxLength={10}
          hint="10 digits, numbers only (no +91)."
          error={fieldErrors.mobile}
        />
        <WebReadOnlyField label="Employee ID" value={employee.employeeId || "—"} />
        <Text style={styles.readOnlyHint}>Auto-generated and cannot be edited.</Text>

        <WebSelectField
          label="Department"
          required
          value={form.department}
          options={departmentOptions}
          onChange={(value) => setField("department", value)}
          placeholder="—"
          searchPlaceholder="Search departments..."
          emptyText="No matching department"
          hint="Suggested departments for this role are listed first."
          error={fieldErrors.department}
        />

        <WebDateField
          label="Date of Joining"
          required
          value={form.dateOfJoining}
          onChange={(value) => setField("dateOfJoining", value)}
          max={todayIso}
          error={fieldErrors.dateOfJoining}
        />

        {isAdmin ? (
          <WebSelectField
            label="Reports To"
            value={form.managerId}
            options={managerOptions}
            onChange={(value) => setField("managerId", value)}
            placeholder="No manager / top level"
            searchPlaceholder="Search people..."
            emptyText="No matching manager"
            hint={`Only roles senior to ${formatRoleLabel(employee.role)} are listed.`}
          />
        ) : null}
      </FormSection>

      {canManageExit ? (
        <FormSection title="Exit Details">
          <Text style={styles.sectionHint}>
            Setting a leaving date will mark this employee inactive immediately.
          </Text>
          <View>
            <WebDateField
              label="Date of Leaving"
              value={form.dateOfLeaving}
              onChange={(value) => setField("dateOfLeaving", value)}
              max={todayIso}
              error={fieldErrors.dateOfLeaving}
            />
            {form.dateOfLeaving ? (
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => setField("dateOfLeaving", "")}
                style={styles.clearDateButton}
              >
                <MaterialIcons name="close" size={14} color="#64748b" />
                <Text style={styles.clearDateText}>Clear leaving date</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <WebTextField
            label="Reason for Leaving"
            value={form.resignationReason}
            onChangeText={(value) => setField("resignationReason", value)}
            multiline
            error={fieldErrors.resignationReason}
          />
        </FormSection>
      ) : null}

      <FormSection title="Personal">
        <WebSelectField
          label="Highest Qualification"
          required
          value={form.highestQualification}
          options={QUALIFICATIONS.map((value) => ({ value, label: value }))}
          onChange={(value) =>
            setForm((prev) => ({
              ...prev,
              highestQualification: value,
              highestQualificationDetail:
                value === "Other" ? prev.highestQualificationDetail : "",
            }))
          }
          placeholder="—"
          searchable={false}
          error={fieldErrors.highestQualification}
        />
        {form.highestQualification === "Other" ? (
          <WebTextField
            label="Specify Qualification"
            required
            value={form.highestQualificationDetail}
            onChangeText={(value) => setField("highestQualificationDetail", value)}
            maxLength={100}
            error={fieldErrors.highestQualificationDetail}
          />
        ) : null}

        <WebSelectField
          label="Gender"
          required
          value={form.gender}
          options={["Male", "Female", "Other"].map((value) => ({ value, label: value }))}
          onChange={(value) => setField("gender", value)}
          placeholder="—"
          searchable={false}
          error={fieldErrors.gender}
        />
        <WebDateField
          label="Date of Birth"
          required
          value={form.dob}
          onChange={(value) => setField("dob", value)}
          max={todayIso}
          error={fieldErrors.dob}
        />
        <WebSelectField
          label="Marital Status"
          required
          value={form.maritalStatus}
          options={["Single", "Married", "Divorced", "Widowed"].map((value) => ({
            value,
            label: value,
          }))}
          onChange={(value) => setField("maritalStatus", value)}
          placeholder="—"
          searchable={false}
          error={fieldErrors.maritalStatus}
        />
        <WebSelectField
          label="Blood Group"
          required
          value={form.bloodGroup}
          options={["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((value) => ({
            value,
            label: value,
          }))}
          onChange={(value) => setField("bloodGroup", value)}
          placeholder="—"
          searchable={false}
          error={fieldErrors.bloodGroup}
        />

        <WebSelectField
          label="State"
          required
          value={form.state}
          options={stateOptions}
          onChange={(value) =>
            setForm((prev) => ({ ...prev, state: value, district: "" }))
          }
          placeholder="Select state"
          searchPlaceholder="Search states..."
          emptyText="No matching state"
          error={fieldErrors.state}
        />
        <WebSelectField
          label="District"
          required
          value={form.district}
          options={districtOptions}
          onChange={(value) => setField("district", value)}
          placeholder={form.state ? "Select district" : "Select state first"}
          searchPlaceholder="Search districts..."
          emptyText="No matching district"
          disabled={!form.state}
          error={fieldErrors.district}
        />
        <WebTextField
          label="Block"
          required
          value={form.block}
          onChangeText={(value) => setField("block", value)}
          maxLength={80}
          error={fieldErrors.block}
        />
        <WebTextField
          label="City / Village"
          required
          value={form.village}
          onChangeText={(value) => setField("village", value)}
          maxLength={80}
          error={fieldErrors.village}
        />
        <WebTextField
          label="Nearby Landmark (optional)"
          value={form.landmark}
          onChangeText={(value) => setField("landmark", value)}
          maxLength={120}
        />
      </FormSection>

      <FormSection title="Emergency Contact">
        <WebTextField
          label="Contact Name"
          required
          value={form.emergencyContactName}
          onChangeText={(value) => setField("emergencyContactName", toPersonNameInput(value))}
          maxLength={60}
          autoCapitalize="words"
          error={fieldErrors.emergencyContactName}
        />
        <WebTextField
          label="Contact Phone"
          required
          value={form.emergencyContactPhone}
          onChangeText={(value) => setField("emergencyContactPhone", toMobileInput(value))}
          keyboardType="number-pad"
          maxLength={10}
          hint="10 digits, numbers only (no +91)."
          error={fieldErrors.emergencyContactPhone}
        />
      </FormSection>

      <FormSection title="Government IDs">
        <WebTextField
          label="Aadhaar Number"
          required
          value={form.aadharNumber}
          onChangeText={(value) => setField("aadharNumber", toAadhaarInput(value))}
          keyboardType="number-pad"
          maxLength={12}
          hint="12 digits, numbers only."
          error={fieldErrors.aadharNumber}
        />
        <WebTextField
          label="PAN Card"
          required
          value={form.panCard}
          onChangeText={(value) => setField("panCard", toPanInput(value))}
          maxLength={10}
          autoCapitalize="characters"
          autoCorrect={false}
          hint="Format: ABCDE1234F."
          error={fieldErrors.panCard}
        />
        <WebTextField
          label="Voter ID"
          required
          value={form.voterId}
          onChangeText={(value) => setField("voterId", toVoterIdInput(value))}
          maxLength={10}
          autoCapitalize="characters"
          autoCorrect={false}
          hint="Format: ABC1234567."
          error={fieldErrors.voterId}
        />
      </FormSection>

      <FormSection title="Bank Details" last>
        <WebTextField
          label="Bank Name"
          required
          value={form.bankName}
          onChangeText={(value) => setField("bankName", value)}
          error={fieldErrors.bankName}
        />
        <WebTextField
          label="Account Number"
          required
          value={form.bankAccountNo}
          onChangeText={(value) => setField("bankAccountNo", toBankAccountInput(value))}
          keyboardType="number-pad"
          maxLength={18}
          hint="9 to 18 digits, numbers only."
          error={fieldErrors.bankAccountNo}
        />
        <WebTextField
          label="IFSC Code"
          required
          value={form.bankIfsc}
          onChangeText={(value) => setField("bankIfsc", toIfscInput(value))}
          maxLength={11}
          autoCapitalize="characters"
          autoCorrect={false}
          hint="Format: SBIN0007421."
          error={fieldErrors.bankIfsc}
        />
      </FormSection>
    </WebModal>
  );
}

const styles = StyleSheet.create({
  photoRow: { flexDirection: "row", alignItems: "center", gap: 16 },
  photoFrame: {
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 2,
    borderColor: "#f8f9fa",
    backgroundColor: "#e7e8e9",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    shadowColor: "#191c1d",
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  uploadButton: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#bccac4",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff",
  },
  uploadButtonText: { fontSize: 14, fontWeight: "600", color: "#191c1d" },
  readOnlyHint: {
    marginTop: -10,
    marginBottom: 14,
    fontSize: 11,
    lineHeight: 15,
    color: "#3d4945",
  },
  sectionHint: {
    fontSize: 11,
    lineHeight: 16,
    color: "#3d4945",
    marginTop: -6,
    marginBottom: 12,
  },
  clearDateButton: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    marginTop: -10,
    marginBottom: 12,
    paddingVertical: 2,
  },
  clearDateText: { fontSize: 11, fontWeight: "600", color: "#64748b" },
  primaryButton: {
    height: 44,
    borderRadius: 999,
    backgroundColor: "#006857",
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 18,
  },
  primaryButtonText: { color: "#ffffff", fontSize: 14, fontWeight: "600" },
  secondaryButton: {
    height: 44,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#bccac4",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff",
  },
  secondaryButtonText: { color: "#191c1d", fontSize: 14, fontWeight: "600" },
});
