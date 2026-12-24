import { Avatar } from "@/components/ui/Avatar";
import {
  FormSection,
  WebDateField,
  WebReadOnlyField,
  WebSelectField,
  WebTextField,
} from "@/components/ui/FormFields";
import { WebModal } from "@/components/ui/WebModal";
import { ErrorNotice, UI } from "@/components/ui/kit";
import { useToast } from "@/context/ToastContext";
import { api } from "@/lib/api";
import { errorMessage, toIsoDateOnly, todayInput } from "@/lib/format";
import {
  INDIA_STATES,
  getDistrictsForState,
  withCurrentOption,
} from "@/lib/indiaLocations";
import { getDepartmentOptions, QUALIFICATIONS } from "@/lib/organization";
import { composeProfileAddress } from "@/lib/profileCompleteness";
import { formatRoleLabel } from "@/lib/roles";
import {
  firstError,
  isBlank,
  toAadhaarInput,
  toBankAccountInput,
  toIfscInput,
  toMobileInput,
  toPanInput,
  toPersonNameInput,
  toVoterIdInput,
  validateAadhaar,
  validateBankAccount,
  validateDateNotFuture,
  validateDateOrder,
  validateEmail,
  validateIfsc,
  validateMobile,
  validatePan,
  validatePersonName,
  validateRequired,
  validateVoterId,
} from "@/lib/validation";
import * as ImagePicker from "expo-image-picker";
import React, { useMemo, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";

type ManagerOption = {
  id: string;
  name?: string | null;
  role?: { name?: string | null; displayName?: string | null; rank?: number | null } | string | null;
};

interface Props {
  visible: boolean;
  person: Record<string, any>;
  managerOptions?: ManagerOption[];
  avatarUploadUrl?: string | null;
  title?: string;
  subtitle?: string;
  icon?: string;
  showEmployment?: boolean;
  canEditDepartment?: boolean;
  canEditReporting?: boolean;
  canEditExit?: boolean;
  readOnlyManagerName?: string;
  onClose: () => void;
  onSubmit: (payload: Record<string, any>) => Promise<void>;
  onAvatarUpdated?: (url: string) => void;
}

function toDateInput(value: unknown): string {
  if (!value) return "";
  return toIsoDateOnly(value as string | number | Date);
}

function toPincodeInput(value: unknown): string {
  return String(value || "")
    .replace(/\D/g, "")
    .slice(0, 6);
}

/** Pull a trailing 6-digit pincode out of a legacy address string. */
function pincodeFromAddress(address: unknown): string {
  const match = String(address || "").match(/(?:^|[^\d])(\d{6})\s*$/);
  return match ? match[1] : "";
}

/** Structured address plus the pincode appended when there is no API field. */
function composeAddressWithPincode(form: Record<string, any>): string {
  const base = composeProfileAddress(form);
  const pincode = String(form.pincode || "").trim();
  if (!pincode) return base;
  return base ? `${base}, ${pincode}` : pincode;
}

function buildInitial(person: Record<string, any> = {}): Record<string, string> {
  return {
    name: person.name || "",
    email: person.email || "",
    mobile: toMobileInput(person.mobile || person.phone || ""),
    address: person.address || "",
    state: person.state || "",
    district: person.district || "",
    block: person.block || "",
    village: person.village || "",
    landmark: person.landmark || "",
    pincode: toPincodeInput(person.pincode || pincodeFromAddress(person.address)),
    department: person.department || "",
    managerId: person.managerId || "",
    dateOfJoining: toDateInput(person.dateOfJoining),
    dateOfLeaving: toDateInput(person.dateOfLeaving),
    resignationReason: person.resignationReason || "",
    gender: person.gender || "",
    dob: toDateInput(person.dob),
    avatar: person.avatar || "",
    maritalStatus: person.maritalStatus || "",
    bloodGroup: person.bloodGroup || "",
    emergencyContactName: person.emergencyContactName || "",
    emergencyContactPhone: toMobileInput(person.emergencyContactPhone || ""),
    aadharNumber: toAadhaarInput(person.aadharNumber || ""),
    panCard: toPanInput(person.panCard || ""),
    voterId: toVoterIdInput(person.voterId || ""),
    highestQualification: person.highestQualification || "",
    highestQualificationDetail: person.highestQualificationDetail || "",
    bankName: person.bankName || "",
    bankAccountNo: toBankAccountInput(person.bankAccountNo || ""),
    bankIfsc: toIfscInput(person.bankIfsc || ""),
  };
}

/**
 * Edit Profile Info modal body + footer, ported from the web app's
 * `PersonalDetailsForm.jsx` as used on the fellow detail page (with employment,
 * department/reporting and exit fields enabled).
 */
export function PersonalDetailsForm({
  visible,
  person,
  managerOptions = [],
  avatarUploadUrl,
  title = "Edit Profile Info",
  subtitle,
  icon,
  showEmployment = true,
  canEditDepartment = true,
  canEditReporting = true,
  canEditExit = true,
  readOnlyManagerName = "",
  onClose,
  onSubmit,
  onAvatarUpdated,
}: Props) {
  const toast = useToast();
  const [form, setForm] = useState<Record<string, string>>(() => buildInitial(person));
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);

  const setField = (field: string, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const roleName = person?.role?.name || (typeof person?.role === "string" ? person.role : "");
  const todayIso = todayInput();

  const stateOptions = useMemo(
    () => withCurrentOption(INDIA_STATES.map((state) => state.name), form.state),
    [form.state],
  );
  const districtOptions = useMemo(
    () => withCurrentOption(getDistrictsForState(form.state), form.district),
    [form.state, form.district],
  );
  const departmentChoices = useMemo(() => {
    const { suggested, others } = getDepartmentOptions(roleName, form.department);
    return [...suggested, ...others];
  }, [roleName, form.department]);

  const managerChoices = useMemo(() => {
    const choices: ManagerOption[] = [...managerOptions];
    if (form.managerId && !choices.some((manager) => manager.id === form.managerId)) {
      choices.unshift({
        id: form.managerId,
        name: person?.manager?.name
          ? `${person.manager.name} (current)`
          : "Current manager",
        role: person?.manager?.role || null,
      });
    }
    return choices;
  }, [managerOptions, form.managerId, person?.manager]);

  const managerSelectOptions = useMemo(
    () => [
      { value: "", label: "No manager / top level" },
      ...managerChoices.map((manager) => {
        const roleLabel =
          typeof manager.role === "string"
            ? manager.role.replaceAll("_", " ")
            : manager.role?.name
              ? String(manager.role.name).replaceAll("_", " ")
              : "";
        return {
          value: manager.id,
          label: `${manager.name || "Unnamed"}${roleLabel ? ` (${roleLabel})` : ""}`,
        };
      }),
    ],
    [managerChoices],
  );

  const departmentOptions = useMemo(
    () => departmentChoices.map((dept) => ({ value: dept, label: dept })),
    [departmentChoices],
  );
  const stateSelectOptions = useMemo(
    () => stateOptions.map((state) => ({ value: state, label: state })),
    [stateOptions],
  );
  const districtSelectOptions = useMemo(
    () => districtOptions.map((district) => ({ value: district, label: district })),
    [districtOptions],
  );

  const initials = (form.name || "F")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const handleAvatarChange = async () => {
    if (!avatarUploadUrl || uploading) return;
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
      const json = await api.upload<{
        success: boolean;
        data?: { avatar?: string };
        error?: string;
      }>(avatarUploadUrl, body);
      if (!json.success) {
        toast.error(json.error || "Failed to upload photo");
        return;
      }
      const url = json.data?.avatar || "";
      setField("avatar", url);
      onAvatarUpdated?.(url);
      toast.success("Photo updated");
    } catch (err) {
      toast.error(errorMessage(err, "Failed to upload photo"));
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    const validationMessage = firstError([
      validatePersonName(form.name, { required: true }),
      validateEmail(form.email, { required: true }),
      validateMobile(form.mobile, { required: true }),
      validateDateNotFuture(form.dob, { required: true, label: "Date of birth" }),
      validateRequired(form.state, "State"),
      validateRequired(form.district, "District"),
      validateRequired(form.block, "Block"),
      validateRequired(form.village, "City / Village"),
      /^\d{6}$/.test(form.pincode) ? null : "Pincode must be exactly 6 digits.",
      validateRequired(form.gender, "Gender"),
      validateRequired(form.maritalStatus, "Marital status"),
      validateRequired(form.bloodGroup, "Blood group"),
      validatePersonName(form.emergencyContactName, { required: true }),
      validateMobile(form.emergencyContactPhone, { required: true }),
      validateAadhaar(form.aadharNumber, { required: true }),
      validatePan(form.panCard, { required: true }),
      validateVoterId(form.voterId, { required: true }),
      validateRequired(form.highestQualification, "Highest qualification"),
      form.highestQualification === "Other"
        ? validateRequired(form.highestQualificationDetail, "Specify qualification")
        : null,
      validateRequired(form.bankName, "Bank name"),
      validateBankAccount(form.bankAccountNo, { required: true }),
      validateIfsc(form.bankIfsc, { required: true }),
      showEmployment && canEditDepartment
        ? validateRequired(form.department, "Department")
        : null,
      showEmployment
        ? validateDateNotFuture(form.dateOfJoining, {
            required: true,
            label: "Date of joining",
          })
        : null,
      showEmployment && canEditExit
        ? validateDateNotFuture(form.dateOfLeaving, { label: "Date of leaving" })
        : null,
      showEmployment && canEditExit && !isBlank(form.dateOfLeaving)
        ? validateRequired(form.resignationReason, "Reason for leaving")
        : null,
      showEmployment && canEditExit && isBlank(form.dateOfLeaving) && !isBlank(form.resignationReason)
        ? "Date of leaving is required when a reason is provided."
        : null,
      showEmployment && canEditExit
        ? validateDateOrder(form.dateOfJoining, form.dateOfLeaving, {
            startLabel: "Date of joining",
            endLabel: "Date of leaving",
          })
        : null,
    ]);

    if (validationMessage) {
      setError(validationMessage);
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({
        ...form,
        address: composeAddressWithPincode(form),
      });
    } catch (err) {
      setError(errorMessage(err, "Failed to update personal details"));
    } finally {
      setSubmitting(false);
    }
  };

  const busy = submitting || uploading;
  const previewAddress = composeAddressWithPincode(form) || "—";

  return (
    <WebModal
      visible={visible}
      title={title}
      subtitle={subtitle ?? person?.name ?? undefined}
      icon={icon}
      onClose={onClose}
      footer={
        <View style={{ gap: 8 }}>
          {error ? <ErrorNotice message={error} /> : null}
          <TouchableOpacity
            activeOpacity={0.8}
            disabled={busy}
            onPress={() => void handleSubmit()}
            style={[styles.primaryButton, busy && { opacity: 0.6 }]}
          >
            {submitting ? <ActivityIndicator size="small" color="#ffffff" /> : null}
            <Text style={styles.primaryButtonText}>
              {submitting ? "Saving..." : "Save Changes"}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.75}
            disabled={submitting}
            onPress={onClose}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>Close</Text>
          </TouchableOpacity>
        </View>
      }
    >
      <FormSection title="Profile Photo">
        <View style={styles.photoRow}>
          <View style={styles.photoFrame}>
            <Avatar
              src={form.avatar}
              name={form.name || initials}
              size={62}
              backgroundColor="#e7e8e9"
              color="#3d4945"
            />
          </View>
          {avatarUploadUrl ? (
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
          ) : null}
        </View>
      </FormSection>

      {showEmployment ? (
        <FormSection title="Employment">
          <WebReadOnlyField label="Employee ID" value={person?.employeeId || "—"} />
          <WebReadOnlyField label="Role" value={formatRoleLabel(person?.role)} />
          {canEditDepartment ? (
            <WebSelectField
              label="Department"
              required
              value={form.department}
              options={departmentOptions}
              onChange={(value) => setField("department", value)}
              placeholder="Select department"
              searchPlaceholder="Search departments..."
              emptyText="No matching department"
            />
          ) : (
            <WebReadOnlyField label="Department" value={form.department || "—"} />
          )}
          {canEditReporting ? (
            <WebSelectField
              label="Reports To"
              value={form.managerId}
              options={managerSelectOptions}
              onChange={(value) => setField("managerId", value)}
              placeholder="No manager / top level"
              searchPlaceholder="Search people..."
              emptyText="No matching manager"
            />
          ) : (
            <WebReadOnlyField
              label="Reports To"
              value={readOnlyManagerName || "No manager / top level"}
            />
          )}
          <WebDateField
            label="Date of Joining"
            required
            value={form.dateOfJoining}
            onChange={(value) => setField("dateOfJoining", value)}
            max={todayIso}
          />
          {canEditExit ? (
            <>
              <WebDateField
                label="Date of Leaving"
                value={form.dateOfLeaving}
                onChange={(value) => setField("dateOfLeaving", value)}
                max={todayIso}
              />
              <WebTextField
                label="Reason for Leaving"
                value={form.resignationReason}
                onChangeText={(value) => setField("resignationReason", value)}
                multiline
              />
            </>
          ) : null}
        </FormSection>
      ) : null}

      <FormSection title="Personal">
        <WebTextField
          label="Full Name"
          required
          value={form.name}
          onChangeText={(value) => setField("name", toPersonNameInput(value))}
          maxLength={60}
          autoCapitalize="words"
        />
        <WebTextField
          label="Email"
          required
          value={form.email}
          onChangeText={(value) => setField("email", value)}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <WebTextField
          label="Mobile / Phone"
          required
          value={form.mobile}
          onChangeText={(value) => setField("mobile", toMobileInput(value))}
          keyboardType="number-pad"
          maxLength={10}
          hint="10 digits, numbers only (no +91)."
        />
        <WebDateField
          label="Date of Birth"
          required
          value={form.dob}
          onChange={(value) => setField("dob", value)}
          max={todayIso}
        />
        <WebSelectField
          label="Gender"
          required
          value={form.gender}
          options={["Male", "Female", "Other"].map((value) => ({ value, label: value }))}
          onChange={(value) => setField("gender", value)}
          placeholder="—"
          searchable={false}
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
        />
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
        />
        {form.highestQualification === "Other" ? (
          <WebTextField
            label="Specify Qualification"
            required
            value={form.highestQualificationDetail}
            onChangeText={(value) => setField("highestQualificationDetail", value)}
            maxLength={100}
          />
        ) : null}
      </FormSection>

      <FormSection title="Address">
        <WebSelectField
          label="State"
          required
          value={form.state}
          options={stateSelectOptions}
          onChange={(value) =>
            setForm((prev) => ({ ...prev, state: value, district: "" }))
          }
          placeholder="Select state"
          searchPlaceholder="Search states..."
          emptyText="No matching state"
        />
        <WebSelectField
          label="District"
          required
          value={form.district}
          options={districtSelectOptions}
          onChange={(value) => setField("district", value)}
          placeholder={form.state ? "Select district" : "Select state first"}
          searchPlaceholder="Search districts..."
          emptyText="No matching district"
          disabled={!form.state}
        />
        <WebTextField
          label="Block"
          required
          value={form.block}
          onChangeText={(value) => setField("block", value)}
          maxLength={80}
        />
        <WebTextField
          label="City / Village"
          required
          value={form.village}
          onChangeText={(value) => setField("village", value)}
          maxLength={80}
        />
        <WebTextField
          label="Pincode"
          required
          value={form.pincode}
          onChangeText={(value) => setField("pincode", toPincodeInput(value))}
          keyboardType="number-pad"
          maxLength={6}
          hint="6 digits, numbers only."
        />
        <WebTextField
          label="Nearby Landmark (optional)"
          value={form.landmark}
          onChangeText={(value) => setField("landmark", value)}
          maxLength={120}
        />
        <View style={styles.addressPreview}>
          <Text style={styles.addressPreviewText}>
            <Text style={styles.addressPreviewLabel}>Address preview: </Text>
            {previewAddress}
          </Text>
        </View>
      </FormSection>

      <FormSection title="Emergency Contact">
        <WebTextField
          label="Contact Name"
          required
          value={form.emergencyContactName}
          onChangeText={(value) => setField("emergencyContactName", toPersonNameInput(value))}
          maxLength={60}
          autoCapitalize="words"
        />
        <WebTextField
          label="Contact Phone"
          required
          value={form.emergencyContactPhone}
          onChangeText={(value) => setField("emergencyContactPhone", toMobileInput(value))}
          keyboardType="number-pad"
          maxLength={10}
          hint="10 digits, numbers only (no +91)."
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
        />
      </FormSection>

      <FormSection title="Bank Details" last>
        <WebTextField
          label="Bank Name"
          required
          value={form.bankName}
          onChangeText={(value) => setField("bankName", value)}
        />
        <WebTextField
          label="Account Number"
          required
          value={form.bankAccountNo}
          onChangeText={(value) => setField("bankAccountNo", toBankAccountInput(value))}
          keyboardType="number-pad"
          maxLength={18}
          hint="9 to 18 digits, numbers only."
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
        />
      </FormSection>
    </WebModal>
  );
}

const styles = StyleSheet.create({
  photoRow: { flexDirection: "row", alignItems: "center", gap: 16 },
  photoFrame: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1,
    borderColor: "#bccac4",
    backgroundColor: "#e7e8e9",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  uploadButton: {
    borderWidth: 1,
    borderColor: "#bccac4",
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: "#ffffff",
  },
  uploadButtonText: { fontSize: 14, fontWeight: "600", color: "#191c1d" },
  addressPreview: {
    backgroundColor: "#f3f4f5",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  addressPreviewText: { fontSize: 12, lineHeight: 17, color: "#3d4945" },
  addressPreviewLabel: { fontWeight: "600", color: "#191c1d" },
  primaryButton: {
    height: 40,
    borderRadius: 999,
    backgroundColor: UI.primary,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
  },
  primaryButtonText: { color: "#ffffff", fontSize: 14, fontWeight: "600" },
  secondaryButton: {
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#bccac4",
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  secondaryButtonText: { color: "#191c1d", fontSize: 14, fontWeight: "600" },
});
