import { Avatar } from "@/components/ui/Avatar";
import {
  WebDateField,
  WebSelectField,
  WebTextField,
} from "@/components/ui/FormFields";
import { ErrorNotice } from "@/components/ui/kit";
import { WebModal } from "@/components/ui/WebModal";
import { api } from "@/lib/api";
import { AFTER_SCHOOL_GRADE_OPTIONS, SCHOOL_GRADE_OPTIONS } from "@/lib/education/students";
import { errorMessage, todayInput } from "@/lib/format";
import { getDistrictsForState, INDIA_STATES, withCurrentOption } from "@/lib/indiaLocations";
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
import * as ImagePicker from "expo-image-picker";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { EDU } from "../educationTheme";
import type { StudentDetailRecord } from "./types";

interface EditFormState {
  name: string;
  dob: string;
  gender: string;
  grade: string;
  gradeGroup: string;
  state: string;
  district: string;
  block: string;
  village: string;
  landmark: string;
  aadharNumber: string;
  primaryLanguage: string;
  email: string;
  address: string;
  guardianName: string;
  guardianRelation: string;
  guardianPhone: string;
  fatherName: string;
  fatherMobile: string;
  motherName: string;
  motherMobile: string;
  enrolmentDate: string;
}

type FieldKey = keyof EditFormState;

function initialEditForm(student: StudentDetailRecord): EditFormState {
  return {
    name: student.name || "",
    dob: student.dob ? String(student.dob).split("T")[0] : "",
    gender: student.gender || "",
    grade: student.grade || "",
    gradeGroup: student.gradeGroup || "",
    state: student.state || "",
    district: student.district || "",
    block: student.block || "",
    village: student.village || "",
    landmark: student.landmark || "",
    aadharNumber: student.aadharNumber || "",
    primaryLanguage: student.primaryLanguage || "",
    email: student.email || "",
    address: student.address || "",
    guardianName: student.guardianName || "",
    guardianRelation: student.guardianRelation || "",
    guardianPhone: toMobileInput(student.guardianPhone || ""),
    fatherName: student.fatherName || "",
    fatherMobile: toMobileInput(student.fatherMobile || ""),
    motherName: student.motherName || "",
    motherMobile: toMobileInput(student.motherMobile || ""),
    enrolmentDate: student.enrolmentDate ? String(student.enrolmentDate).split("T")[0] : "",
  };
}

function validateEditForm(form: EditFormState) {
  const errors: Partial<Record<FieldKey, string>> = {};
  const required: [FieldKey, string][] = [
    ["name", "Full Name is required."],
    ["dob", "Date of Birth is required."],
    ["gender", "Gender is required."],
    ["grade", "Grade is required."],
    ["gradeGroup", "Grade Group is required."],
    ["state", "State is required."],
    ["district", "District is required."],
    ["block", "Block is required."],
    ["village", "City / Village is required."],
    ["primaryLanguage", "Primary Language is required."],
    ["fatherName", "Father's Name is required."],
    ["fatherMobile", "Father's Mobile is required."],
    ["motherName", "Mother's Name is required."],
    ["enrolmentDate", "Enrolment Date is required."],
  ];
  for (const [key, message] of required) {
    if (!String(form[key] || "").trim()) errors[key] = message;
  }
  const checks: [FieldKey, string | null][] = [
    ["name", validatePersonName(form.name, { required: true })],
    ["dob", validateDateNotFuture(form.dob, { required: true, label: "Date of birth" })],
    ["guardianName", validatePersonName(form.guardianName)],
    ["guardianPhone", validateMobile(form.guardianPhone)],
    ["email", validateEmail(form.email)],
    ["fatherName", validatePersonName(form.fatherName, { required: true })],
    ["fatherMobile", validateMobile(form.fatherMobile, { required: true })],
    ["motherName", validatePersonName(form.motherName, { required: true })],
    ["motherMobile", validateMobile(form.motherMobile)],
    ["aadharNumber", validateAadhaar(form.aadharNumber)],
    [
      "enrolmentDate",
      validateDateNotFuture(form.enrolmentDate, {
        required: true,
        label: "Enrolment date",
      }),
    ],
  ];
  for (const [key, message] of checks) {
    if (!errors[key] && message) errors[key] = message;
  }
  return errors;
}

/** Edit Student Info modal shared by both detail pages. */
export function EditStudentModal({
  visible,
  kind,
  student,
  endpoint,
  photoEndpoint,
  onClose,
  onSaved,
  onNotify,
}: {
  visible: boolean;
  kind: "school" | "after-school";
  student: StudentDetailRecord;
  endpoint: string;
  photoEndpoint: string;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
  onNotify?: (message: string, tone?: "success" | "error" | "info") => void;
}) {
  const [form, setForm] = useState<EditFormState>(() => initialEditForm(student));
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [photo, setPhoto] = useState<{ uri: string; fileName?: string | null; mimeType?: string | null } | null>(null);
  const submitLockRef = useRef(false);

  useEffect(() => {
    if (!visible) return;
    setForm(initialEditForm(student));
    setErrors({});
    setFormError(null);
    setSaving(false);
    setPhoto(null);
  }, [visible, student]);

  const update = (key: FieldKey, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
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
    const nextErrors = validateEditForm(form);
    const firstError = Object.values(nextErrors)[0];
    if (firstError) {
      setErrors(nextErrors);
      setFormError(firstError);
      return;
    }

    submitLockRef.current = true;
    setSaving(true);
    setFormError(null);
    let photoFailed = false;
    try {
      const response = await api.patch<{ success?: boolean; error?: string }>(
        endpoint,
        form,
      );
      if (response?.success === false) {
        throw new Error(response.error || "Failed to save");
      }

      if (photo) {
        try {
          const body = new FormData();
          body.append("photo", {
            uri: photo.uri,
            name: photo.fileName || `student-${Date.now()}.jpg`,
            type: photo.mimeType || "image/jpeg",
          } as unknown as Blob);
          await api.upload(photoEndpoint, body);
        } catch (photoError) {
          photoFailed = true;
          console.error("Failed to upload student photo:", photoError);
        }
      }

      await onSaved();
      onNotify?.(
        photoFailed
          ? "Details saved, but the photo could not be uploaded."
          : "Details saved",
        photoFailed ? "error" : "success",
      );
      onClose();
    } catch (err) {
      setFormError(errorMessage(err, "Failed to save"));
    } finally {
      submitLockRef.current = false;
      setSaving(false);
    }
  };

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

  const baseGrades = kind === "after-school" ? AFTER_SCHOOL_GRADE_OPTIONS : SCHOOL_GRADE_OPTIONS;
  const gradeOptions = [
    { value: "", label: "Select grade..." },
    ...baseGrades.map((grade) => ({ value: grade, label: grade })),
    ...(form.grade && !baseGrades.includes(form.grade)
      ? [{ value: form.grade, label: form.grade }]
      : []),
  ];
  const gradeGroupOptions = [
    { value: "", label: "Select grade group..." },
    { value: "Primary", label: "Primary" },
    { value: "Middle", label: "Middle" },
    { value: "Secondary", label: "Secondary" },
    { value: "Senior Secondary", label: "Senior Secondary" },
  ];
  const today = todayInput();

  return (
    <WebModal
      visible={visible}
      title="Edit Student Info"
      onClose={onClose}
      footer={
        <View style={{ gap: 8 }}>
          {formError ? <Text style={styles.footerError}>{formError}</Text> : null}
          <TouchableOpacity
            disabled={saving}
            onPress={() => void handleSubmit()}
            style={[styles.footerPrimary, saving && { opacity: 0.5 }]}
          >
            <Text style={styles.footerPrimaryText}>
              {saving ? "Saving..." : "Save Changes"}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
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
            <Image source={{ uri: photo.uri }} style={styles.photoImage} />
          ) : (
            <Avatar
              src={student.photoUrl}
              name={student.name}
              size={64}
              backgroundColor="#e7e8e9"
              color={EDU.onSurfaceVariant}
            />
          )}
        </View>
        <TouchableOpacity onPress={() => void handlePickPhoto()} style={styles.photoButton}>
          <Text style={styles.photoButtonText}>
            {photo ? "Change Photo" : "Upload Photo"}
          </Text>
        </TouchableOpacity>
        {photo ? (
          <TouchableOpacity onPress={() => setPhoto(null)} hitSlop={8}>
            <Text style={styles.removePhotoText}>Remove</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <WebTextField
        label="Full Name"
        required
        value={form.name}
        onChangeText={(value) => update("name", toPersonNameInput(value))}
        maxLength={60}
        error={errors.name}
      />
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
        searchable={false}
        presentation="inline"
        error={errors.grade}
      />
      <WebSelectField
        label="Grade Group"
        required
        value={form.gradeGroup}
        options={gradeGroupOptions}
        onChange={(value) => update("gradeGroup", value)}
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
        searchable
        presentation="inline"
        error={errors.state}
      />
      <WebSelectField
        label="District"
        required
        value={form.district}
        options={[
          { value: "", label: form.state ? "Select district..." : "Select state first" },
          ...districtOptions,
        ]}
        onChange={(value) => update("district", value)}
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
        maxLength={80}
        error={errors.block}
      />
      <WebTextField
        label="City / Village"
        required
        value={form.village}
        onChangeText={(value) => update("village", value)}
        maxLength={80}
        error={errors.village}
      />
      <WebTextField
        label="Nearby Landmark (optional)"
        value={form.landmark}
        onChangeText={(value) => update("landmark", value)}
        maxLength={120}
      />
      <WebTextField
        label="Primary Language"
        required
        value={form.primaryLanguage}
        onChangeText={(value) => update("primaryLanguage", value)}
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
        label="Email"
        value={form.email}
        onChangeText={(value) => update("email", value)}
        keyboardType="email-address"
        autoCapitalize="none"
        error={errors.email}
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
  );
}

const styles = StyleSheet.create({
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
  footerPrimaryText: { fontSize: 14, fontWeight: "600", color: "#ffffff" },
  footerSecondary: {
    minHeight: 36,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  footerSecondaryText: { fontSize: 14, fontWeight: "600", color: EDU.onSurface },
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
    overflow: "hidden",
    backgroundColor: "#e7e8e9",
    alignItems: "center",
    justifyContent: "center",
  },
  photoImage: { width: "100%", height: "100%" },
  photoButton: {
    minHeight: 36,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    paddingHorizontal: 16,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  photoButtonText: { fontSize: 14, fontWeight: "600", color: EDU.onSurface },
  removePhotoText: { fontSize: 14, fontWeight: "600", color: EDU.error },
});
