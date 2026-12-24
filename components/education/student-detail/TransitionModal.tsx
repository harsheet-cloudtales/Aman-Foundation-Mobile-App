import { WebSelectField, WebTextField } from "@/components/ui/FormFields";
import { ErrorNotice } from "@/components/ui/kit";
import { WebModal } from "@/components/ui/WebModal";
import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { EDU } from "../educationTheme";
import type { TransitionRecord } from "./types";

export interface TransitionFormState {
  academicYear: string;
  month: string;
  status: string;
  description: string;
  location: string;
}

const ACADEMIC_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const STATUS_OPTIONS = [
  { value: "CONTINUING_EDUCATION", label: "Continuing Education" },
  { value: "ENROLLED_COLLEGE", label: "Enrolled in College" },
  { value: "WORKING", label: "Working" },
  { value: "DROPOUT", label: "Dropout" },
  { value: "OTHER", label: "Other" },
];

export function makeDefaultTransitionForm(): TransitionFormState {
  const now = new Date();
  return {
    academicYear: `${now.getFullYear() - 1}-${now.getFullYear()}`,
    month: ACADEMIC_MONTHS[now.getMonth()] || "",
    status: "CONTINUING_EDUCATION",
    description: "",
    location: "",
  };
}

export function transitionFormFromRecord(record: TransitionRecord): TransitionFormState {
  return {
    academicYear: record.academicYear || "",
    month: record.month || "",
    status: record.status || "CONTINUING_EDUCATION",
    description: record.description || "",
    location: record.location || "",
  };
}

/** Add / Edit Transition Record modal from the web detail pages. */
export function TransitionModal({
  visible,
  kind,
  editing,
  onClose,
  onSave,
  onNotify,
}: {
  visible: boolean;
  kind: "school" | "after-school";
  editing: TransitionRecord | null;
  onClose: () => void;
  onSave: (form: TransitionFormState) => Promise<void>;
  onNotify?: (message: string, tone?: "success" | "error" | "info") => void;
}) {
  const [form, setForm] = useState<TransitionFormState>(makeDefaultTransitionForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setForm(editing ? transitionFormFromRecord(editing) : makeDefaultTransitionForm());
    setError(null);
    setSaving(false);
  }, [visible, editing]);

  const yearOptions = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const years = Array.from(
      { length: 6 },
      (_, index) => `${currentYear - index - 1}-${currentYear - index}`,
    );
    if (form.academicYear && !years.includes(form.academicYear)) {
      years.unshift(form.academicYear);
    }
    return [{ value: "", label: "" }, ...years.map((year) => ({ value: year, label: year }))];
  }, [form.academicYear]);

  const monthOptions = useMemo(() => {
    const months = [...ACADEMIC_MONTHS];
    if (form.month && !months.includes(form.month)) months.unshift(form.month);
    return [{ value: "", label: "" }, ...months.map((month) => ({ value: month, label: month }))];
  }, [form.month]);

  const update = (key: keyof TransitionFormState, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(form);
      onNotify?.(
        editing ? "Transition updated" : "Transition record added",
        "success",
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save transition");
    } finally {
      setSaving(false);
    }
  };

  return (
    <WebModal
      visible={visible}
      title={editing ? "Edit Transition" : "Add Transition Record"}
      onClose={onClose}
      footer={
        <View style={{ gap: 8 }}>
          {error ? <Text style={styles.footerError}>{error}</Text> : null}
          <TouchableOpacity
            disabled={saving}
            onPress={() => void handleSave()}
            style={[styles.footerPrimary, saving && { opacity: 0.5 }]}
          >
            <Text style={styles.footerPrimaryText}>
              {saving ? "Saving..." : editing ? "Update" : "Add Transition"}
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
      {error ? (
        <View style={{ marginBottom: 12 }}>
          <ErrorNotice message={error} />
        </View>
      ) : null}

      <WebSelectField
        label="Academic Year"
        value={form.academicYear}
        options={yearOptions}
        onChange={(value) => update("academicYear", value)}
        searchable={false}
        presentation="inline"
      />
      <WebSelectField
        label="Month"
        value={form.month}
        options={monthOptions}
        onChange={(value) => update("month", value)}
        searchable={false}
        presentation="inline"
      />
      <WebSelectField
        label="Status"
        value={form.status}
        options={STATUS_OPTIONS}
        onChange={(value) => update("status", value)}
        searchable={false}
        presentation="inline"
      />
      <WebTextField
        label={form.status === "OTHER" ? "Describe (Other)" : "Description"}
        value={form.description}
        onChangeText={(value) => update("description", value)}
        multiline
      />
      <WebTextField
        label="Location"
        value={form.location}
        onChangeText={(value) => update("location", value)}
      />
      <Text style={styles.contextNote}>
        {kind === "after-school"
          ? "Record the learner's transition after completing the after-school programme."
          : "Record the student's school transition after completing the programme."}
      </Text>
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
  contextNote: {
    fontSize: 11,
    lineHeight: 16,
    color: EDU.onSurfaceVariant,
    marginTop: -4,
  },
});
