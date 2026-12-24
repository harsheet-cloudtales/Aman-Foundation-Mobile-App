import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { WebDateField, WebSelectField } from "@/components/ui/FormFields";
import { WebModal } from "@/components/ui/WebModal";
import { ErrorNotice, LoadingState } from "@/components/ui/kit";
import { useToast } from "@/context/ToastContext";
import { api, ApiError } from "@/lib/api";
import { errorMessage, formatDate } from "@/lib/format";
import { resolveMediaUrl } from "@/lib/media";
import { getISTDateKey } from "@/lib/time";
import { useAuth } from "@/lib/useAuth";
import { MaterialIcons } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

const SUBJECT_OPTIONS = ["English", "Assamese", "Mathematics", "Reading Fluency", "Other"];

function FeedbackSection({
  label,
  value,
  tone,
}: {
  label: string;
  value?: string | null;
  tone: { bg: string; border: string; text: string };
}) {
  if (!value) return null;
  return (
    <View style={[styles.sectionBox, { backgroundColor: tone.bg, borderColor: tone.border }]}>
      <Text style={[styles.sectionLabel, { color: tone.text }]}>{label.toUpperCase()}</Text>
      <Text style={styles.sectionText}>{value}</Text>
    </View>
  );
}

function FeedbackFieldLabel({ label }: { label: string }) {
  return <Text style={styles.formLabel}>{label.toUpperCase()}</Text>;
}

function getApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) return error.message || fallback;
  return fallback;
}

function IndividualFeedbackFormModal({
  feedback,
  fellowId,
  onClose,
  onSaved,
}: {
  feedback: any | null;
  fellowId: string;
  onClose: () => void;
  onSaved: (record: any, isNew: boolean) => void;
}) {
  const toast = useToast();
  const isNew = !feedback;

  const initialSubjectIsOther =
    feedback?.subject === "Other" ||
    Boolean(feedback?.subject && !SUBJECT_OPTIONS.includes(feedback.subject));

  const [date, setDate] = useState(() => {
    if (feedback?.date) {
      const d = new Date(feedback.date);
      if (!Number.isNaN(d.getTime())) {
        const month = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${d.getFullYear()}-${month}-${day}`;
      }
    }
    return getISTDateKey();
  });
  const [classroomLevel, setClassroomLevel] = useState(feedback?.classroomLevel || "");
  const [classGroup, setClassGroup] = useState(feedback?.classGroup || "");
  const [subject, setSubject] = useState(
    initialSubjectIsOther ? "Other" : feedback?.subject || "",
  );
  const [subjectOther, setSubjectOther] = useState(
    initialSubjectIsOther ? feedback?.subjectOther || feedback?.subject || "" : "",
  );
  const [lessonPlanLink, setLessonPlanLink] = useState(feedback?.lessonPlanLink || "");
  const [lessonPlanFeedback, setLessonPlanFeedback] = useState(
    Boolean(feedback?.lessonPlanFeedback),
  );
  const [strengths, setStrengths] = useState(feedback?.strengths || "");
  const [areasOfDevelopment, setAreasOfDevelopment] = useState(
    feedback?.areasOfDevelopment || "",
  );
  const [nextStepsFellow, setNextStepsFellow] = useState(feedback?.nextStepsFellow || "");
  const [nextStepPM, setNextStepPM] = useState(feedback?.nextStepPM || "");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    if (!date || !subject) {
      toast.error("Date and Subject are required");
      return;
    }
    if (subject === "Other" && !subjectOther.trim()) {
      toast.error("Please specify the subject");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        date,
        classroomLevel,
        classGroup,
        subject,
        subjectOther: subject === "Other" ? subjectOther : "",
        lessonPlanLink,
        lessonPlanFeedback,
        strengths,
        areasOfDevelopment,
        nextStepsFellow,
        nextStepPM,
      };
      const response = isNew
        ? await api.post<{ success: boolean; data?: any; error?: string }>(
            `/api/fellows/${fellowId}/individual-feedback`,
            payload,
          )
        : await api.patch<{ success: boolean; data?: any; error?: string }>(
            `/api/fellows/${fellowId}/individual-feedback/${feedback.id}`,
            payload,
          );
      if (!response.success || !response.data) {
        toast.error(response.error || "Failed to save feedback");
        return;
      }
      toast.success(isNew ? "Feedback added successfully!" : "Feedback updated successfully!");
      onSaved?.(response.data, isNew);
    } catch (err) {
      console.error("Failed to save individual feedback:", err);
      toast.error(getApiErrorMessage(err, "An error occurred while saving feedback"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <WebModal
      visible
      title={isNew ? "Add Individual Feedback" : "Edit Individual Feedback"}
      onClose={onClose}
      footer={
        <View style={{ gap: 8 }}>
          <TouchableOpacity
            activeOpacity={0.8}
            disabled={saving}
            onPress={() => void handleSubmit()}
            style={[styles.primaryButton, saving && { opacity: 0.6 }]}
          >
            {saving ? <ActivityIndicator size="small" color="#ffffff" /> : null}
            <Text style={styles.primaryButtonText}>
              {saving ? "Saving..." : isNew ? "Save Feedback" : "Update Feedback"}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={onClose}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      }
    >
      <View style={{ gap: 16 }}>
        <View style={{ gap: 16 }}>
          <View>
            <FeedbackFieldLabel label="Date" />
            <WebDateField compact value={date} onChange={setDate} containerStyle={{ marginBottom: 0 }} />
          </View>
          <View>
            <FeedbackFieldLabel label="Classroom Level" />
            <TextInput
              value={classroomLevel}
              onChangeText={setClassroomLevel}
              placeholder="e.g. Grade 3"
              placeholderTextColor="rgba(61,73,69,0.7)"
              style={styles.formInput}
            />
          </View>
          <View>
            <FeedbackFieldLabel label="Class Group" />
            <TextInput
              value={classGroup}
              onChangeText={setClassGroup}
              placeholder="e.g. Group A"
              placeholderTextColor="rgba(61,73,69,0.7)"
              style={styles.formInput}
            />
          </View>
          <View>
            <FeedbackFieldLabel label="Subject" />
            <WebSelectField
              compact
              value={subject}
              options={[
                { value: "", label: "Select Subject" },
                ...SUBJECT_OPTIONS.map((option) => ({ value: option, label: option })),
              ]}
              onChange={setSubject}
              placeholder="Select Subject"
              searchable={false}
              containerStyle={{ marginBottom: 0 }}
            />
          </View>
          {subject === "Other" ? (
            <View>
              <FeedbackFieldLabel label="Specify Subject" />
              <TextInput
                value={subjectOther}
                onChangeText={setSubjectOther}
                placeholder="Enter subject name"
                placeholderTextColor="rgba(61,73,69,0.7)"
                style={styles.formInput}
              />
            </View>
          ) : null}
          <View>
            <FeedbackFieldLabel label="Lesson Plan (Link)" />
            <TextInput
              value={lessonPlanLink}
              onChangeText={setLessonPlanLink}
              placeholder="https://..."
              placeholderTextColor="rgba(61,73,69,0.7)"
              autoCapitalize="none"
              keyboardType="url"
              style={styles.formInput}
            />
          </View>
        </View>

        <TouchableOpacity
          activeOpacity={0.75}
          style={styles.checkRow}
          onPress={() => setLessonPlanFeedback((prev) => !prev)}
        >
          <View style={[styles.checkbox, lessonPlanFeedback && styles.checkboxChecked]}>
            {lessonPlanFeedback ? (
              <MaterialIcons name="check" size={12} color="#ffffff" />
            ) : null}
          </View>
          <Text style={styles.checkLabel}>Lesson plan feedback provided</Text>
        </TouchableOpacity>

        <View>
          <FeedbackFieldLabel label="Strengths" />
          <TextInput
            value={strengths}
            onChangeText={setStrengths}
            placeholder="What did the fellow do well?"
            placeholderTextColor="rgba(61,73,69,0.7)"
            multiline
            style={[styles.formInput, styles.formTextarea]}
          />
        </View>
        <View>
          <FeedbackFieldLabel label="Areas of Development" />
          <TextInput
            value={areasOfDevelopment}
            onChangeText={setAreasOfDevelopment}
            placeholder="Areas to improve"
            placeholderTextColor="rgba(61,73,69,0.7)"
            multiline
            style={[styles.formInput, styles.formTextarea]}
          />
        </View>
        <View>
          <FeedbackFieldLabel label="Next Steps for Fellow" />
          <TextInput
            value={nextStepsFellow}
            onChangeText={setNextStepsFellow}
            placeholder="Action items for the fellow"
            placeholderTextColor="rgba(61,73,69,0.7)"
            multiline
            style={[styles.formInput, styles.formTextarea]}
          />
        </View>
        <View>
          <FeedbackFieldLabel label="Next Step for PM" />
          <TextInput
            value={nextStepPM}
            onChangeText={setNextStepPM}
            placeholder="Action items for the program manager"
            placeholderTextColor="rgba(61,73,69,0.7)"
            multiline
            style={[styles.formInput, styles.formTextarea]}
          />
        </View>
      </View>
    </WebModal>
  );
}

/**
 * Individual Feedback Tracking section, ported from the web app's
 * IndividualFeedbackView + IndividualFeedbackForm (full manage mode on the
 * fellow detail page, read-only mode on the fellow's own profile).
 */
export function IndividualFeedbackSection({
  fellowId,
  canManage = false,
}: {
  fellowId: string;
  canManage?: boolean;
}) {
  const toast = useToast();
  const { user } = useAuth();
  const canDelete = String(user?.roleName || "").toUpperCase() === "ADMIN";

  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);

  const load = useCallback(async () => {
    if (!fellowId) return;
    setLoading(true);
    setError(null);
    try {
      const response = await api.get<{ success: boolean; data?: any[] }>(
        `/api/fellows/${fellowId}/individual-feedback`,
      );
      setRecords(response.data || []);
    } catch (err) {
      console.error("Failed to load individual feedback:", err);
      setError(errorMessage(err, "An error occurred while loading feedback"));
    } finally {
      setLoading(false);
    }
  }, [fellowId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaved = (record: any, isNew: boolean) => {
    setRecords((prev) => {
      if (isNew) return [record, ...prev];
      const idx = prev.findIndex((item) => item.id === record.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = record;
        return copy;
      }
      return [record, ...prev];
    });
    setShowForm(false);
    setEditing(null);
  };

  const deleteRecord = async (target: any) => {
    try {
      const response = await api.del<{ success: boolean }>(
        `/api/fellows/${fellowId}/individual-feedback/${target.id}`,
      );
      if (response.success === false) throw new Error("Failed to delete feedback");
      setRecords((prev) => prev.filter((record) => record.id !== target.id));
      toast.success("Feedback deleted successfully!");
    } catch (err) {
      console.error("Failed to delete individual feedback:", err);
      toast.error(getApiErrorMessage(err, "An error occurred while deleting feedback"));
    }
  };

  return (
    <View style={{ gap: 24 }}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Individual Feedback Tracking</Text>
        {canManage ? (
          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.addButton}
            onPress={() => {
              setEditing(null);
              setShowForm(true);
            }}
          >
            <MaterialIcons name="add" size={16} color="#ffffff" />
            <Text style={styles.addButtonText}>Add Feedback</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {loading ? (
        <LoadingState label="Loading feedback..." />
      ) : error ? (
        <ErrorNotice message={error} onRetry={() => void load()} />
      ) : records.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            No individual feedback has been recorded yet.
            {canManage ? ' Click “Add Feedback” to create the first entry.' : ""}
          </Text>
        </View>
      ) : (
        <View style={{ gap: 20 }}>
          {records.map((record) => (
            <View key={record.id} style={styles.card}>
              <View style={styles.cardTop}>
                <View style={styles.tagsRow}>
                  <MaterialIcons name="calendar-today" size={20} color="#006857" />
                  <Text style={styles.dateText}>{formatDate(record.date)}</Text>
                  <View style={styles.subjectPill}>
                    <Text style={styles.subjectPillText}>
                      {record.subject === "Other"
                        ? record.subjectOther || "Other"
                        : record.subject}
                    </Text>
                  </View>
                  {record.classroomLevel ? (
                    <View style={styles.metaPill}>
                      <MaterialIcons name="school" size={14} color="#3d4945" />
                      <Text style={styles.metaPillText}>{record.classroomLevel}</Text>
                    </View>
                  ) : null}
                  {record.classGroup ? (
                    <View style={styles.metaPill}>
                      <MaterialIcons name="groups" size={14} color="#3d4945" />
                      <Text style={styles.metaPillText}>{record.classGroup}</Text>
                    </View>
                  ) : null}
                </View>

                {canManage ? (
                  <View style={styles.cardActions}>
                    <TouchableOpacity
                      activeOpacity={0.7}
                      style={styles.actionIconButton}
                      onPress={() => {
                        setEditing(record);
                        setShowForm(true);
                      }}
                      accessibilityLabel="Edit feedback"
                    >
                      <MaterialIcons name="edit" size={18} color="#3d4945" />
                    </TouchableOpacity>
                    {canDelete ? (
                      <TouchableOpacity
                        activeOpacity={0.7}
                        style={styles.actionIconButton}
                        onPress={() => setDeleteTarget(record)}
                        accessibilityLabel="Delete feedback"
                      >
                        <MaterialIcons name="delete" size={18} color="#3d4945" />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ) : null}
              </View>

              {record.lessonPlanLink || record.lessonPlanFeedback ? (
                <View style={styles.linkRow}>
                  {record.lessonPlanLink ? (
                    <TouchableOpacity
                      activeOpacity={0.75}
                      style={styles.lessonLink}
                      onPress={() => {
                        const url = resolveMediaUrl(record.lessonPlanLink) || record.lessonPlanLink;
                        void WebBrowser.openBrowserAsync(url);
                      }}
                    >
                      <MaterialIcons name="link" size={16} color="#2563eb" />
                      <Text style={styles.lessonLinkText}>View Lesson Plan</Text>
                    </TouchableOpacity>
                  ) : null}
                  {record.lessonPlanFeedback ? (
                    <View style={styles.feedbackProvided}>
                      <MaterialIcons name="check-circle" size={16} color="#047857" />
                      <Text style={styles.feedbackProvidedText}>
                        Lesson Plan Feedback Provided
                      </Text>
                    </View>
                  ) : null}
                </View>
              ) : null}

              <View style={{ gap: 12 }}>
                <FeedbackSection
                  label="Strengths"
                  value={record.strengths}
                  tone={{
                    bg: "rgba(236,253,245,0.6)",
                    border: "#d1fae5",
                    text: "#047857",
                  }}
                />
                <FeedbackSection
                  label="Areas of Development"
                  value={record.areasOfDevelopment}
                  tone={{
                    bg: "rgba(255,251,235,0.6)",
                    border: "#fef3c7",
                    text: "#b45309",
                  }}
                />
                <FeedbackSection
                  label="Next Steps for Fellow"
                  value={record.nextStepsFellow}
                  tone={{
                    bg: "rgba(239,246,255,0.6)",
                    border: "#dbeafe",
                    text: "#1d4ed8",
                  }}
                />
                <FeedbackSection
                  label="Next Step for PM"
                  value={record.nextStepPM}
                  tone={{
                    bg: "rgba(245,243,255,0.6)",
                    border: "#ede9fe",
                    text: "#6d28d9",
                  }}
                />
              </View>

              <View style={styles.authorRow}>
                <MaterialIcons name="person" size={14} color="#94a3b8" />
                <Text style={styles.authorText}>
                  Added by:{" "}
                  <Text style={styles.authorName}>{record.author?.name || "Unknown"}</Text>
                </Text>
                <View style={styles.authorDot} />
                <Text style={styles.authorText}>{formatDate(record.createdAt)}</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {showForm ? (
        <IndividualFeedbackFormModal
          feedback={editing}
          fellowId={fellowId}
          onClose={() => {
            setShowForm(false);
            setEditing(null);
          }}
          onSaved={handleSaved}
        />
      ) : null}

      <ConfirmDialog
        visible={Boolean(deleteTarget)}
        title="Delete Feedback"
        message="Are you sure you want to delete this feedback entry? This action is permanent and cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          const target = deleteTarget;
          if (target) void deleteRecord(target);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  title: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: "700",
    color: "#191c1d",
    flexShrink: 1,
  },
  addButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#006857",
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    shadowColor: "#006857",
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  addButtonText: { fontSize: 12, fontWeight: "600", color: "#ffffff" },
  emptyCard: {
    backgroundColor: "#ffffff",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.1)",
    padding: 32,
    alignItems: "center",
  },
  emptyText: {
    fontSize: 16,
    lineHeight: 24,
    color: "#3d4945",
    textAlign: "center",
  },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.1)",
    padding: 24,
    shadowColor: "#191c1d",
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  cardTop: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 16,
    marginBottom: 16,
  },
  tagsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    flex: 1,
    minWidth: 180,
  },
  dateText: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "700",
    color: "#191c1d",
  },
  subjectPill: {
    backgroundColor: "#7cf8da",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  subjectPillText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    color: "#00201a",
  },
  metaPill: {
    backgroundColor: "#edeeef",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metaPillText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    color: "#3d4945",
  },
  cardActions: { flexDirection: "row", alignItems: "center", gap: 4 },
  actionIconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  linkRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
  },
  lessonLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#f1f5f9",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  lessonLinkText: { fontSize: 12, lineHeight: 16, fontWeight: "600", color: "#2563eb" },
  feedbackProvided: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#ecfdf5",
    borderWidth: 1,
    borderColor: "#d1fae5",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  feedbackProvidedText: { fontSize: 12, lineHeight: 16, fontWeight: "700", color: "#047857" },
  sectionBox: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  sectionLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 6,
  },
  sectionText: {
    fontSize: 14,
    lineHeight: 22,
    color: "#334155",
  },
  authorRow: {
    marginTop: 16,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  authorText: { fontSize: 12, lineHeight: 16, color: "#94a3b8" },
  authorName: { fontWeight: "600", color: "#191c1d" },
  authorDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: "#e1e3e4" },
  formLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    color: "#64748b",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  formInput: {
    minHeight: 40,
    borderWidth: 1,
    borderColor: "#bccac4",
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
    fontSize: 14,
    lineHeight: 20,
    color: "#191c1d",
    backgroundColor: "#ffffff",
  },
  formTextarea: {
    minHeight: 62,
    textAlignVertical: "top",
    paddingTop: 8,
  },
  checkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#bccac4",
    borderRadius: 16,
  },
  checkbox: {
    width: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: "#bccac4",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff",
  },
  checkboxChecked: { backgroundColor: "#006857", borderColor: "#006857" },
  checkLabel: { flex: 1, fontSize: 14, fontWeight: "500", color: "#191c1d" },
  primaryButton: {
    height: 40,
    borderRadius: 999,
    backgroundColor: "#006857",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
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
