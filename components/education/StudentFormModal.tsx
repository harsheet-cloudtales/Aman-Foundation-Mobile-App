import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  WebDateField,
  WebSelectField,
  WebTextField,
} from "@/components/ui/FormFields";
import { ErrorNotice } from "@/components/ui/kit";
import { WebModal } from "@/components/ui/WebModal";
import { api } from "@/lib/api";
import {
  AFTER_SCHOOL_GRADE_OPTIONS,
  EMPTY_STUDENT_FORM,
  SCHOOL_GRADE_OPTIONS,
  buildStudentPayload,
  gradeGroupOptionsFor,
  validateStudentForm,
  type DirectoryUnit,
  type StudentFormState,
  type StudentKind,
} from "@/lib/education/students";
import { errorMessage, todayInput } from "@/lib/format";
import { getDistrictsForState, INDIA_STATES, withCurrentOption } from "@/lib/indiaLocations";
import { useAuth } from "@/lib/useAuth";
import {
  toAadhaarInput,
  toMobileInput,
  toPersonNameInput,
  validateAadhaar,
  validateDateNotFuture,
  validateEmail,
  validateMobile,
  validatePersonName,
} from "@/lib/validation";
import { MaterialIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { EDU } from "./educationTheme";

type FieldErrors = Partial<Record<keyof StudentFormState, string>>;

interface PickedPhoto {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
}

function requiredFieldErrors(kind: StudentKind, form: StudentFormState): FieldErrors {
  const errors: FieldErrors = {};
  if (!form.name.trim()) errors.name = "Full Name is required.";
  if (kind === "after-school") {
    if (!form.centreId) errors.centreId = "Centre is required.";
  } else if (!form.schoolId) {
    errors.schoolId = "Partner School Linkage is required.";
  }
  if (!form.dob) errors.dob = "Date of Birth is required.";
  if (!form.gender) errors.gender = "Gender is required.";
  if (!form.grade) errors.grade = "Grade is required.";
  if (!form.gradeGroup) errors.gradeGroup = "Grade Group is required.";
  if (!form.state) errors.state = "State is required.";
  if (!form.district) errors.district = "District is required.";
  if (!form.block.trim()) errors.block = "Block is required.";
  if (!form.village.trim()) errors.village = "City / Village is required.";
  if (!form.primaryLanguage.trim()) errors.primaryLanguage = "Primary Language is required.";
  if (!form.fatherName.trim()) errors.fatherName = "Father's Name is required.";
  if (!form.fatherMobile.trim()) errors.fatherMobile = "Father's Mobile is required.";
  if (!form.motherName.trim()) errors.motherName = "Mother's Name is required.";
  if (!form.enrolmentDate) errors.enrolmentDate = "Enrolment Date is required.";

  const formatChecks: [keyof StudentFormState, string | null][] = [
    ["name", validatePersonName(form.name, { required: true })],
    ["dob", validateDateNotFuture(form.dob, { required: true, label: "Date of birth" })],
    ["guardianName", validatePersonName(form.guardianName)],
    ["fatherName", validatePersonName(form.fatherName, { required: true })],
    ["motherName", validatePersonName(form.motherName, { required: true })],
    ["guardianPhone", validateMobile(form.guardianPhone)],
    ["fatherMobile", validateMobile(form.fatherMobile, { required: true })],
    ["motherMobile", validateMobile(form.motherMobile)],
    ["email", validateEmail(form.email)],
    ["aadharNumber", validateAadhaar(form.aadharNumber)],
    [
      "enrolmentDate",
      validateDateNotFuture(form.enrolmentDate, {
        required: true,
        label: "Enrolment date",
      }),
    ],
  ];
  for (const [field, message] of formatChecks) {
    if (!errors[field] && message) errors[field] = message;
  }
  return errors;
}

/**
 * Add Student modal ported from the web Students / After School Students pages.
 * Keeps the same field order, labels, conditional centre-fellow selector,
 * photo flow and POST payloads as the browser version.
 */
export function StudentFormModal({
  visible,
  kind,
  units,
  onClose,
  onCreated,
  onNotify,
}: {
  visible: boolean;
  kind: StudentKind;
  units: DirectoryUnit[];
  onClose: () => void;
  onCreated: () => Promise<void> | void;
  onNotify?: (message: string, tone?: "success" | "error" | "info") => void;
}) {
  const isAfterSchool = kind === "after-school";
  const { user } = useAuth();
  const isFellow = String(user?.roleName || "").toUpperCase() === "FELLOW";
  const endpoint = isAfterSchool ? "/api/after-school-students" : "/api/students";
  const photoBase = isAfterSchool ? "/api/after-school-students" : "/api/students";

  const [form, setForm] = useState<StudentFormState>({ ...EMPTY_STUDENT_FORM });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [removePhotoOpen, setRemovePhotoOpen] = useState(false);
  const [centreFellows, setCentreFellows] = useState<{ id: string; name: string }[]>([]);
  const [loadingFellows, setLoadingFellows] = useState(false);
  const submitLockRef = useRef(false);
  const fellowsRequestRef = useRef(0);

  useEffect(() => {
    if (!visible) return;
    setForm({ ...EMPTY_STUDENT_FORM });
    setErrors({});
    setFormError(null);
    setSaving(false);
    setPhoto(null);
    setRemovePhotoOpen(false);
    setCentreFellows([]);
    setLoadingFellows(false);
    fellowsRequestRef.current += 1;
  }, [visible, kind]);

  const stateOptions = useMemo(
    () =>
      withCurrentOption(
        INDIA_STATES.map((state) => state.name),
        form.state,
      ).map((state) => ({ value: state, label: state })),
    [form.state],
  );

  const districtOptions = useMemo(
    () =>
      withCurrentOption(
        getDistrictsForState(form.state),
        form.district,
      ).map((district) => ({ value: district, label: district })),
    [form.state, form.district],
  );

  const update = (name: keyof StudentFormState, value: string) => {
    setForm((current) => ({ ...current, [name]: value }));
    setErrors((current) => {
      if (!current[name]) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  };

  const handleStateChange = (state: string) => {
    setForm((current) => ({ ...current, state, district: "" }));
    setErrors((current) => {
      const next = { ...current };
      delete next.state;
      delete next.district;
      return next;
    });
  };

  const handleCentreChange = async (centreId: string) => {
    setForm((current) => ({
      ...current,
      centreId,
      fellowId: "",
    }));
    setErrors((current) => {
      if (!current.centreId) return current;
      const next = { ...current };
      delete next.centreId;
      return next;
    });
    setCentreFellows([]);
    setLoadingFellows(false);

    const requestId = fellowsRequestRef.current + 1;
    fellowsRequestRef.current = requestId;
    if (!centreId) return;

    setLoadingFellows(true);
    try {
      const response = await api.get<{ success: boolean; data?: any[] }>(
        `/api/after-school-centres/${centreId}/fellows`,
      );
      if (fellowsRequestRef.current !== requestId) return;
      if (response.success) setCentreFellows(response.data || []);
    } catch (err) {
      console.error("Failed to load centre fellows:", err);
    } finally {
      if (fellowsRequestRef.current === requestId) setLoadingFellows(false);
    }
  };

  const handlePickPhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setFormError("Library access is needed to upload a photo.");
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
    setPhoto({
      uri: asset.uri,
      fileName: asset.fileName,
      mimeType: asset.mimeType,
    });
  };

  const handleSubmit = async () => {
    if (submitLockRef.current) return;

    const nextErrors = requiredFieldErrors(kind, form);
    const firstError = Object.values(nextErrors)[0];
    if (firstError) {
      setErrors(nextErrors);
      setFormError(firstError);
      return;
    }
    const validation = validateStudentForm(kind, form);
    if (validation) {
      setFormError(validation);
      return;
    }

    submitLockRef.current = true;
    setSaving(true);
    setFormError(null);
    setErrors({});
    try {
      const response = await api.post<{
        success: boolean;
        data?: { id?: string };
        error?: string;
      }>(endpoint, buildStudentPayload(kind, form));

      if (!response.success) {
        throw new Error(response.error || "Failed to add student");
      }

      const newId = response.data?.id;
      if (photo && newId) {
        try {
          const body = new FormData();
          body.append("photo", {
            uri: photo.uri,
            name: photo.fileName || `student-${Date.now()}.jpg`,
            type: photo.mimeType || "image/jpeg",
          } as unknown as Blob);
          await api.upload(`${photoBase}/${newId}/photo`, body);
        } catch (photoError) {
          console.error("Failed to upload student photo:", photoError);
        }
      }

      await onCreated();
      onNotify?.("Student added successfully", "success");
      onClose();
    } catch (err) {
      setFormError(errorMessage(err, "Failed to add student. Please try again."));
    } finally {
      submitLockRef.current = false;
      setSaving(false);
    }
  };

  const today = todayInput();

  const unitOptions = units.map((unit) => ({
    value: unit.id,
    label: unit.name,
  }));

  const gradeOptions = (
    isAfterSchool ? AFTER_SCHOOL_GRADE_OPTIONS : SCHOOL_GRADE_OPTIONS
  ).map((grade) => ({ value: grade, label: grade }));

  return (
    <>
      <WebModal
        visible={visible}
        title={
          isAfterSchool
            ? "Add New After School Student"
            : "Add New Student Record"
        }
        onClose={onClose}
        footer={
          <View style={{ gap: 8 }}>
            {formError ? (
              <Text style={styles.footerError}>{formError}</Text>
            ) : null}
            <TouchableOpacity
              activeOpacity={0.8}
              disabled={saving}
              onPress={() => void handleSubmit()}
              style={[styles.footerPrimary, saving && { opacity: 0.5 }]}
            >
              <Text style={styles.footerPrimaryText}>
                {saving ? "Adding..." : "Add Student"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.8}
              disabled={saving}
              onPress={onClose}
              style={[styles.footerSecondary, saving && { opacity: 0.5 }]}
            >
              <Text style={styles.footerSecondaryText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        }
      >
        {formError ? (
          <View style={{ marginBottom: 16 }}>
            <ErrorNotice message={formError} />
          </View>
        ) : null}

        <View style={styles.photoRow}>
          <View style={styles.photoCircle}>
            {photo ? (
              <Image
                source={{ uri: photo.uri }}
                style={styles.photoImage}
                resizeMode="cover"
              />
            ) : (
              <MaterialIcons
                name="person"
                size={30}
                color={EDU.onSurfaceVariant}
              />
            )}
          </View>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => void handlePickPhoto()}
            style={styles.photoButton}
          >
            <Text style={styles.photoButtonText}>
              {photo ? "Change Photo" : "Upload Photo"}
            </Text>
          </TouchableOpacity>
          {photo ? (
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => setRemovePhotoOpen(true)}
              hitSlop={8}
            >
              <Text style={styles.removePhotoText}>Remove</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <WebTextField
          label="Full Name"
          required
          value={form.name}
          onChangeText={(value) => update("name", toPersonNameInput(value))}
          placeholder="e.g. Aarav Kumar"
          maxLength={60}
          error={errors.name}
        />

        {isAfterSchool ? (
          <WebSelectField
            label="Centre"
            required
            value={form.centreId}
            options={unitOptions}
            onChange={(value) => void handleCentreChange(value)}
            placeholder="Select community learning centre..."
            searchPlaceholder="Search centres..."
            emptyText="No centres found"
            searchable
            presentation="inline"
            error={errors.centreId}
          />
        ) : (
          <WebSelectField
            label="Partner School Linkage"
            required
            value={form.schoolId}
            options={unitOptions}
            onChange={(value) => update("schoolId", value)}
            placeholder="Select partner school..."
            searchPlaceholder="Search schools..."
            emptyText="No schools found"
            searchable
            presentation="inline"
            error={errors.schoolId}
          />
        )}

        {isAfterSchool && !isFellow ? (
          <WebSelectField
            label="Assign under Fellow (Optional)"
            value={form.fellowId}
            options={centreFellows.map((fellow) => ({
              value: fellow.id,
              label: fellow.name,
            }))}
            onChange={(value) => update("fellowId", value)}
            placeholder={
              form.centreId
                ? loadingFellows
                  ? "Loading fellows..."
                  : "Select fellow..."
                : "Select a centre first"
            }
            searchPlaceholder="Search fellows..."
            emptyText="No fellows found"
            disabled={!form.centreId}
            searchable
            presentation="inline"
          />
        ) : null}

        <WebDateField
          label="Date of Birth"
          required
          value={form.dob}
          onChange={(value) => update("dob", value)}
          max={today}
          error={errors.dob}
        />

        <WebSelectField
          label="Gender"
          required
          value={form.gender}
          options={[
            { value: "", label: "" },
            { value: "Male", label: "Male" },
            { value: "Female", label: "Female" },
            { value: "Other", label: "Other" },
          ]}
          onChange={(value) => update("gender", value)}
          placeholder="Select gender..."
          searchable={false}
          presentation="inline"
          error={errors.gender}
        />

        <WebSelectField
          label="Grade"
          required
          value={form.grade}
          options={gradeOptions}
          onChange={(value) => update("grade", value)}
          placeholder="Select grade..."
          searchable={false}
          presentation="inline"
          error={errors.grade}
        />

        <WebSelectField
          label="Grade Group"
          required
          value={form.gradeGroup}
          options={gradeGroupOptionsFor(kind)}
          onChange={(value) => update("gradeGroup", value)}
          placeholder="Select grade group..."
          searchable={false}
          presentation="inline"
          error={errors.gradeGroup}
        />

        <WebSelectField
          label="State"
          required
          value={form.state}
          options={[{ value: "", label: "Select state..." }, ...stateOptions]}
          onChange={handleStateChange}
          placeholder="Select state..."
          searchPlaceholder="Search states..."
          emptyText="No states found"
          searchable
          presentation="inline"
          error={errors.state}
        />

        <WebSelectField
          label="District"
          required
          value={form.district}
          options={[
            {
              value: "",
              label: form.state ? "Select district..." : "Select state first",
            },
            ...districtOptions,
          ]}
          onChange={(value) => update("district", value)}
          placeholder={form.state ? "Select district..." : "Select state first"}
          searchPlaceholder="Search districts..."
          emptyText="No districts found"
          disabled={!form.state}
          searchable
          presentation="inline"
          error={errors.district}
        />

        <WebTextField
          label="Block"
          required
          value={form.block}
          onChangeText={(value) => update("block", value)}
          placeholder="e.g. Kalgachia"
          maxLength={80}
          error={errors.block}
        />

        <WebTextField
          label="City / Village"
          required
          value={form.village}
          onChangeText={(value) => update("village", value)}
          placeholder="e.g. Bartary"
          maxLength={80}
          error={errors.village}
        />

        <WebTextField
          label="Nearby Landmark (optional)"
          value={form.landmark}
          onChangeText={(value) => update("landmark", value)}
          placeholder="e.g. Near the community hall"
          maxLength={120}
        />

        <WebTextField
          label="Primary Language"
          required
          value={form.primaryLanguage}
          onChangeText={(value) => update("primaryLanguage", value)}
          placeholder={isAfterSchool ? undefined : "e.g. Hindi"}
          error={errors.primaryLanguage}
        />

        <WebTextField
          label="Aadhaar Number (optional)"
          value={form.aadharNumber}
          onChangeText={(value) => update("aadharNumber", toAadhaarInput(value))}
          keyboardType="number-pad"
          maxLength={12}
          hint="Optional. 12 digits, numbers only."
          error={errors.aadharNumber}
        />

        <WebTextField
          label="Guardian Name"
          value={form.guardianName}
          onChangeText={(value) => update("guardianName", toPersonNameInput(value))}
          maxLength={60}
          error={errors.guardianName}
        />

        <WebTextField
          label="Guardian Relation"
          value={form.guardianRelation}
          onChangeText={(value) => update("guardianRelation", value)}
          placeholder="e.g. Father"
        />

        <WebTextField
          label="Guardian Phone"
          value={form.guardianPhone}
          onChangeText={(value) => update("guardianPhone", toMobileInput(value))}
          keyboardType="phone-pad"
          maxLength={10}
          hint="10 digits, numbers only (no +91)."
          error={errors.guardianPhone}
        />

        <WebTextField
          label="Email"
          value={form.email}
          onChangeText={(value) => update("email", value)}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          error={errors.email}
        />

        <WebTextField
          label="Father's Name"
          required
          value={form.fatherName}
          onChangeText={(value) => update("fatherName", toPersonNameInput(value))}
          maxLength={60}
          error={errors.fatherName}
        />

        <WebTextField
          label="Father's Mobile"
          required
          value={form.fatherMobile}
          onChangeText={(value) => update("fatherMobile", toMobileInput(value))}
          keyboardType="phone-pad"
          maxLength={10}
          hint="10 digits, numbers only (no +91)."
          error={errors.fatherMobile}
        />

        <WebTextField
          label="Mother's Name"
          required
          value={form.motherName}
          onChangeText={(value) => update("motherName", toPersonNameInput(value))}
          maxLength={60}
          error={errors.motherName}
        />

        <WebTextField
          label="Mother's Mobile"
          value={form.motherMobile}
          onChangeText={(value) => update("motherMobile", toMobileInput(value))}
          keyboardType="phone-pad"
          maxLength={10}
          hint="10 digits, numbers only (no +91)."
          error={errors.motherMobile}
        />

        <WebDateField
          label="Enrolment Date"
          required
          value={form.enrolmentDate}
          onChange={(value) => update("enrolmentDate", value)}
          max={today}
          error={errors.enrolmentDate}
        />
      </WebModal>

      <ConfirmDialog
        visible={removePhotoOpen}
        title="Remove Photo"
        message="Remove the selected student photo?"
        confirmText="Remove"
        onClose={() => setRemovePhotoOpen(false)}
        onConfirm={() => setPhoto(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  photoRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 16,
    marginBottom: 16,
  },
  photoCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: EDU.surfaceContainerHigh,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  photoImage: { width: "100%", height: "100%" },
  photoButton: {
    minHeight: 36,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    backgroundColor: EDU.surfaceContainerLowest,
    paddingHorizontal: 16,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  photoButtonText: {
    fontSize: 14,
    fontWeight: "600",
    color: EDU.onSurface,
  },
  removePhotoText: {
    fontSize: 14,
    fontWeight: "600",
    color: EDU.error,
  },
  footerError: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    color: EDU.error,
    textAlign: "center",
    marginBottom: 2,
  },
  footerPrimary: {
    minHeight: 36,
    borderRadius: 999,
    backgroundColor: EDU.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  footerPrimaryText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#ffffff",
  },
  footerSecondary: {
    minHeight: 36,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    backgroundColor: EDU.surfaceContainerLowest,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  footerSecondaryText: {
    fontSize: 14,
    fontWeight: "600",
    color: EDU.onSurface,
  },
});
