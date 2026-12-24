import { WebDateField, WebSelectField, WebTextField } from "@/components/ui/FormFields";
import { ErrorNotice } from "@/components/ui/kit";
import { WebModal } from "@/components/ui/WebModal";
import { sortSubjectOptions } from "@/lib/education/assessmentOptions";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { EDU } from "../educationTheme";
import type {
  AssessmentFormRecord,
  AssessmentTemplateState,
  StudentDetailRecord,
} from "./types";

interface SubjectResponseDraft {
  subjectTemplateId: string;
  selectedOption: string;
}

interface AssessmentFormDataState {
  assessmentType: string;
  date: string;
  isEnrolledInSchool: boolean | null;
  reasonNotEnrolled: string;
  subjectResponses: SubjectResponseDraft[];
  flnScores: Record<string, string | number>;
  selAnswers: Record<string, string>;
}

function buildInitialData(
  templates: AssessmentTemplateState,
  editingForm: AssessmentFormRecord | null,
): AssessmentFormDataState {
  const activeSubjectTemplates = (templates.subjectTemplates || []).filter(
    (template) => !template.archived,
  );
  const subjectResponses = activeSubjectTemplates.map((template: any) => {
    const existing = (editingForm?.subjectResponses || []).find(
      (response) => response.subjectTemplateId === template.id,
    );
    return {
      subjectTemplateId: template.id,
      selectedOption: existing?.selectedOption || "",
    };
  });

  const flnScores: Record<string, string | number> = {};
  (templates.flnCategories || []).forEach((category: any) => {
    (category.questions || []).forEach((question: any) => {
      const existing = (editingForm?.flnResponses || []).find(
        (response) => response.flnQuestionId === question.id,
      );
      flnScores[question.id] =
        existing && existing.score !== null && existing.score !== undefined
          ? existing.score
          : "";
    });
  });

  const selAnswers: Record<string, string> = {};
  (templates.selQuestions || []).forEach((question: any) => {
    const existing = (editingForm?.selResponses || []).find(
      (response) => response.selQuestionId === question.id,
    );
    selAnswers[question.id] = existing?.answer || "";
  });

  return {
    assessmentType: editingForm?.assessmentType || "",
    date: editingForm?.date ? String(editingForm.date).split("T")[0] : "",
    isEnrolledInSchool:
      editingForm?.isEnrolledInSchool === undefined
        ? null
        : editingForm.isEnrolledInSchool,
    reasonNotEnrolled: editingForm?.reasonNotEnrolled || "",
    subjectResponses,
    flnScores,
    selAnswers,
  };
}

function ReadOnlyBox({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.roLabel}>{label}</Text>
      <View style={styles.roBox}>
        <Text style={styles.roValue}>{value}</Text>
      </View>
    </View>
  );
}

/**
 * New / Edit Assessment Form modal ported from the web student detail pages.
 * School forms include the SEL tab; after-school forms have Basic, Enrollment,
 * Subjects and RF only.
 */
export function AssessmentFormModal({
  visible,
  kind,
  student,
  user,
  templates,
  editingForm,
  onClose,
  onSave,
  onNotify,
}: {
  visible: boolean;
  kind: "school" | "after-school";
  student: StudentDetailRecord;
  user?: { name?: string | null; fellowName?: string | null } | null;
  templates: AssessmentTemplateState;
  editingForm: AssessmentFormRecord | null;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => Promise<void>;
  onNotify?: (message: string, tone?: "success" | "error" | "info") => void;
}) {
  const includeSel = kind === "school";
  const [activeTab, setActiveTab] = useState("basic");
  const [data, setData] = useState<AssessmentFormDataState>(() =>
    buildInitialData(templates, editingForm),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setActiveTab("basic");
    setData(buildInitialData(templates, editingForm));
    setSaving(false);
    setError(null);
  }, [visible, editingForm, templates]);

  const activeSubjectTemplates = useMemo(
    () => (templates.subjectTemplates || []).filter((template) => !template.archived),
    [templates.subjectTemplates],
  );

  const unit = kind === "after-school" ? student.centre : student.school;
  const age = student.dob
    ? `${Math.floor(
        (new Date().getTime() - new Date(student.dob).getTime()) / 31557600000,
      )} Years`
    : "—";

  const tabs = [
    { key: "basic", label: "Basic Info" },
    { key: "enrollment", label: "Enrollment" },
    { key: "subjects", label: "Subjects" },
    { key: "fln", label: "RF" },
    ...(includeSel ? [{ key: "sel", label: "SEL" }] : []),
  ];

  const updateSubjectResponse = (templateId: string, option: string) => {
    setData((current) => ({
      ...current,
      subjectResponses: current.subjectResponses.map((response) =>
        response.subjectTemplateId === templateId
          ? { ...response, selectedOption: option }
          : response,
      ),
    }));
  };

  const updateFlnScore = (questionId: string, marks: number, raw: string) => {
    const cleaned = raw.replace(/[^0-9.]/g, "");
    let value: string | number = cleaned;
    if (cleaned !== "") {
      const parsed = Number.parseFloat(cleaned);
      if (Number.isNaN(parsed)) value = "";
      else value = Math.min(Math.max(0, parsed), Number(marks) || 0);
    }
    setData((current) => ({
      ...current,
      flnScores: { ...current.flnScores, [questionId]: value },
    }));
  };

  const handleSave = async () => {
    if (saving) return;
    if (!data.assessmentType || !data.date) {
      setError("Assessment Type and Date are required.");
      setActiveTab("basic");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        assessmentType: data.assessmentType,
        date: data.date,
        isEnrolledInSchool: data.isEnrolledInSchool,
        reasonNotEnrolled: data.reasonNotEnrolled || null,
        subjectResponses: data.subjectResponses.filter(
          (response) => response.selectedOption,
        ),
        flnScores: Object.fromEntries(
          Object.entries(data.flnScores).filter(
            ([, value]) => value !== "" && value !== null,
          ),
        ),
      };
      if (includeSel) {
        payload.selAnswers = Object.fromEntries(
          Object.entries(data.selAnswers).filter(
            ([, value]) => value !== "" && value !== null,
          ),
        );
      }
      await onSave(payload);
      onNotify?.(
        editingForm ? "Assessment form updated" : "Assessment form saved",
        "success",
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save assessment form",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <WebModal
      visible={visible}
      title={editingForm ? "Edit Assessment Form" : "New Assessment Form"}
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
              {saving
                ? "Saving..."
                : editingForm
                  ? "Update"
                  : "Save Assessment"}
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

      <View style={styles.tabs}>
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              style={[styles.tab, active && styles.tabActive]}
              activeOpacity={0.8}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {activeTab === "basic" ? (
        <View style={{ gap: 12 }}>
          <View style={styles.roGrid}>
            <View style={styles.roRow}>
              <ReadOnlyBox
                label="Fellow / Manager Name"
                value={user?.fellowName || user?.name || "—"}
              />
              <ReadOnlyBox label="Student Name" value={student.name || "—"} />
            </View>
            <View style={styles.roRow}>
              <ReadOnlyBox label="Gender" value={student.gender || "—"} />
              <ReadOnlyBox label="Age" value={age} />
            </View>
            <View style={styles.roRow}>
              <ReadOnlyBox label="Class / Grade" value={student.grade || "—"} />
            </View>
            <View style={styles.roRow}>
              <ReadOnlyBox
                label={kind === "after-school" ? "Centre Name" : "School Name"}
                value={unit?.name || "Unassigned"}
              />
            </View>
          </View>

          <WebSelectField
            label="Assessment Type"
            required
            value={data.assessmentType}
            options={[
              { value: "", label: "" },
              { value: "BASELINE", label: "BASELINE" },
              { value: "MIDLINE", label: "MIDLINE" },
              { value: "ENDLINE", label: "ENDLINE" },
            ]}
            onChange={(value) =>
              setData((current) => ({ ...current, assessmentType: value }))
            }
            searchable={false}
            presentation="inline"
          />
          <WebDateField
            label="Date"
            required
            value={data.date}
            onChange={(value) =>
              setData((current) => ({ ...current, date: value }))
            }
          />
        </View>
      ) : null}

      {activeTab === "enrollment" ? (
        <View style={{ gap: 16 }}>
          <View style={{ gap: 8 }}>
            <Text style={styles.enrollQuestion}>
              Is the child enrolled in School?
            </Text>
            <View style={{ flexDirection: "row", gap: 24 }}>
              {[true, false].map((value) => {
                const selected = data.isEnrolledInSchool === value;
                return (
                  <TouchableOpacity
                    key={String(value)}
                    style={styles.radioRow}
                    onPress={() =>
                      setData((current) => ({
                        ...current,
                        isEnrolledInSchool: value,
                        reasonNotEnrolled: value
                          ? ""
                          : current.reasonNotEnrolled,
                      }))
                    }
                    activeOpacity={0.75}
                  >
                    <MaterialIcons
                      name={
                        selected
                          ? "radio-button-checked"
                          : "radio-button-unchecked"
                      }
                      size={20}
                      color={selected ? EDU.primary : EDU.onSurfaceVariant}
                    />
                    <Text style={styles.radioLabel}>{value ? "Yes" : "No"}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
          {data.isEnrolledInSchool === false ? (
            <WebTextField
              label="If no, why?"
              value={data.reasonNotEnrolled}
              onChangeText={(value) =>
                setData((current) => ({
                  ...current,
                  reasonNotEnrolled: value,
                }))
              }
              multiline
            />
          ) : null}
        </View>
      ) : null}

      {activeTab === "subjects" ? (
        <View style={{ gap: 4 }}>
          {activeSubjectTemplates.length === 0 ? (
            <Text style={styles.emptyText}>No subject templates configured.</Text>
          ) : (
            activeSubjectTemplates.map((template: any) => {
              const response = data.subjectResponses.find(
                (entry) => entry.subjectTemplateId === template.id,
              );
              const optionValues = Array.isArray(template.options)
                ? sortSubjectOptions(template.options)
                : [];
              return (
                <WebSelectField
                  key={template.id}
                  label={template.name}
                  value={response?.selectedOption || ""}
                  options={[
                    { value: "", label: "" },
                    ...optionValues.map((option) => ({
                      value: option,
                      label: option,
                    })),
                  ]}
                  onChange={(value) =>
                    updateSubjectResponse(template.id, value)
                  }
                  searchable={false}
                  presentation="inline"
                />
              );
            })
          )}
        </View>
      ) : null}

      {activeTab === "fln" ? (
        <View>
          {templates.flnCategories.length === 0 ? (
            <Text style={styles.emptyText}>No RF categories configured.</Text>
          ) : (
            <>
              {templates.flnCategories.map((category: any) => {
                const catScore = (category.questions || []).reduce(
                  (sum: number, question: any) =>
                    sum + (Number.parseFloat(String(data.flnScores[question.id] ?? "")) || 0),
                  0,
                );
                const catMax = (category.questions || []).reduce(
                  (sum: number, question: any) => sum + (question.marks || 0),
                  0,
                );
                return (
                  <View key={category.id} style={styles.flnCard}>
                    <View style={styles.flnHeader}>
                      <Text style={styles.flnTitle}>{category.name}</Text>
                      <Text style={styles.flnCount}>
                        {catScore}/{catMax}
                      </Text>
                    </View>
                    {(category.questions || []).map((question: any) => (
                      <View key={question.id} style={styles.flnQuestionRow}>
                        <Text style={styles.flnQuestionText}>
                          Q{question.order}. {question.questionText}
                        </Text>
                        <View style={styles.flnScoreRow}>
                          <TextInput
                            value={String(data.flnScores[question.id] ?? "")}
                            onChangeText={(text) =>
                              updateFlnScore(question.id, question.marks || 0, text)
                            }
                            keyboardType="decimal-pad"
                            style={styles.flnInput}
                          />
                          <Text style={styles.flnMarks}>/ {question.marks}</Text>
                        </View>
                      </View>
                    ))}
                  </View>
                );
              })}
              <View style={styles.flnTotalRow}>
                <Text style={styles.flnTotalText}>
                  Total RF:{" "}
                  {Object.values(data.flnScores).reduce<number>(
                    (sum, value) => sum + (Number.parseFloat(String(value)) || 0),
                    0,
                  )}{" "}
                  /{" "}
                  {templates.flnCategories.reduce(
                    (sum: number, category: any) =>
                      sum +
                      (category.questions || []).reduce(
                        (questionSum: number, question: any) =>
                          questionSum + (question.marks || 0),
                        0,
                      ),
                    0,
                  )}
                </Text>
              </View>
            </>
          )}
        </View>
      ) : null}

      {activeTab === "sel" && includeSel ? (
        <ScrollView nestedScrollEnabled style={{ maxHeight: 420 }}>
          {templates.selQuestions.length === 0 ? (
            <Text style={styles.emptyText}>No SEL questions configured.</Text>
          ) : (
            templates.selQuestions.map((question: any) => (
              <View key={question.id} style={styles.selQuestion}>
                <Text style={styles.selQuestionText}>
                  Q{question.order}. {question.questionText}
                </Text>
                <WebSelectField
                  value={data.selAnswers[question.id] || ""}
                  options={[
                    { value: "", label: "Select..." },
                    ...(Array.isArray(question.options) ? question.options : []).map(
                      (option: string) => ({ value: option, label: option }),
                    ),
                  ]}
                  onChange={(value) =>
                    setData((current) => ({
                      ...current,
                      selAnswers: {
                        ...current.selAnswers,
                        [question.id]: value,
                      },
                    }))
                  }
                  searchable={false}
                  presentation="inline"
                />
              </View>
            ))
          )}
        </ScrollView>
      ) : null}
    </WebModal>
  );
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(188,202,196,0.2)",
    paddingBottom: 8,
    marginBottom: 16,
  },
  tab: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: EDU.surfaceContainerLow,
  },
  tabActive: { backgroundColor: EDU.primary },
  tabText: { fontSize: 12, fontWeight: "600", color: EDU.onSurfaceVariant },
  tabTextActive: { color: "#ffffff" },
  roGrid: { gap: 12 },
  roRow: { flexDirection: "row", gap: 12 },
  roLabel: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "600",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
    marginBottom: 4,
  },
  roBox: {
    minHeight: 36,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    borderRadius: 16,
    backgroundColor: EDU.surfaceContainerLow,
    paddingHorizontal: 10,
    paddingVertical: 8,
    justifyContent: "center",
  },
  roValue: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
    color: EDU.onSurface,
  },
  enrollQuestion: { fontSize: 14, fontWeight: "600", color: EDU.onSurface },
  radioRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  radioLabel: { fontSize: 14, color: EDU.onSurface },
  emptyText: {
    textAlign: "center",
    paddingVertical: 16,
    fontSize: 12,
    color: EDU.onSurfaceVariant,
  },
  flnCard: {
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    borderRadius: 16,
    padding: 16,
    marginBottom: 24,
  },
  flnHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 12,
  },
  flnTitle: { fontSize: 14, fontWeight: "700", color: EDU.onSurface },
  flnCount: { fontSize: 12, color: EDU.onSurfaceVariant },
  flnQuestionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 6,
  },
  flnQuestionText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: EDU.onSurfaceVariant,
  },
  flnScoreRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  flnInput: {
    width: 64,
    height: 32,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    borderRadius: 16,
    backgroundColor: EDU.surface,
    paddingHorizontal: 8,
    paddingVertical: 4,
    textAlign: "center",
    fontSize: 14,
    color: EDU.onSurface,
  },
  flnMarks: { fontSize: 12, color: EDU.onSurfaceVariant },
  flnTotalRow: {
    borderTopWidth: 1,
    borderTopColor: "rgba(188,202,196,0.2)",
    paddingTop: 8,
    alignItems: "flex-end",
  },
  flnTotalText: { fontSize: 14, fontWeight: "700", color: EDU.onSurface },
  selQuestion: {
    borderBottomWidth: 1,
    borderBottomColor: "rgba(188,202,196,0.1)",
    paddingBottom: 12,
    marginBottom: 12,
  },
  selQuestionText: {
    fontSize: 14,
    fontWeight: "500",
    color: EDU.onSurface,
    marginBottom: 6,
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
});
