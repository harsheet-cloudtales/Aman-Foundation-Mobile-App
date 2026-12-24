import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { WebModal } from "@/components/ui/WebModal";
import { WebDateField } from "@/components/ui/FormFields";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import {
  INSTITUTION_CONFIG,
  type InstitutionKind,
} from "@/lib/education/institutions";
import { EDU } from "../educationTheme";

export interface AttendanceStudent {
  id: string;
  name: string;
  studentId?: string | null;
  grade?: string | null;
  attendance?: number | string | null;
}

interface AttendanceResponse {
  success: boolean;
  data?: { studentId: string; status: string }[];
  learningAssessments?: { studentId: string; canRead: boolean }[];
  homework?: { studentId: string; homeworkStatus: string }[];
}

function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/**
 * Port of the web Bulk Mark Attendance modal on school / centre detail pages.
 */
export function InstitutionAttendanceModal({
  visible,
  kind,
  institutionId,
  students,
  canEdit,
  initialDate,
  onClose,
  onSaved,
}: {
  visible: boolean;
  kind: InstitutionKind;
  institutionId: string;
  students: AttendanceStudent[];
  canEdit: boolean;
  initialDate: string;
  onClose: () => void;
  onSaved: (wasEditing: boolean) => Promise<void> | void;
}) {
  const base = `${INSTITUTION_CONFIG[kind].endpoint}/${institutionId}`;
  const studentsRef = useRef(students);
  studentsRef.current = students;

  const [attendanceDate, setAttendanceDate] = useState(initialDate || todayIso());
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [isEditingAttendance, setIsEditingAttendance] = useState(false);
  const [viewOnlyMode, setViewOnlyMode] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);
  const [loadingExisting, setLoadingExisting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchQ, setSearchQ] = useState("");
  const [includeLearningAssessment, setIncludeLearningAssessment] = useState(false);
  const [includeHomework, setIncludeHomework] = useState(false);
  const [learningAssessmentMap, setLearningAssessmentMap] = useState<Record<string, boolean>>({});
  const [homeworkMap, setHomeworkMap] = useState<Record<string, string>>({});

  const fetchRequestRef = useRef(0);

  const loadExistingAttendance = useCallback(
    async (date: string) => {
      const requestId = fetchRequestRef.current + 1;
      fetchRequestRef.current = requestId;
      const list = studentsRef.current;
      setLoadingExisting(true);
      setError(null);
      try {
        const json = await api.get<AttendanceResponse>(
          `${base}/attendance?date=${encodeURIComponent(date)}`,
        );
        if (fetchRequestRef.current !== requestId) return;
        if (json.success && (json.data || []).length > 0) {
          setIsEditingAttendance(true);
          const presentIds = new Set(
            (json.data || [])
              .filter(
                (entry) =>
                  entry.status === "Present" ||
                  entry.status === "Late" ||
                  entry.status === "Excused",
              )
              .map((entry) => entry.studentId),
          );
          setSelection(presentIds);
          setViewOnlyMode(true);
        } else {
          setIsEditingAttendance(false);
          setSelection(new Set(list.map((student) => student.id)));
          setViewOnlyMode(false);
        }

        if (json.learningAssessments && json.learningAssessments.length > 0) {
          const map: Record<string, boolean> = {};
          json.learningAssessments.forEach((entry) => {
            map[entry.studentId] = entry.canRead;
          });
          setLearningAssessmentMap(map);
          setIncludeLearningAssessment(true);
        } else {
          setLearningAssessmentMap({});
          setIncludeLearningAssessment(false);
        }

        if (json.homework && json.homework.length > 0) {
          const map: Record<string, string> = {};
          json.homework.forEach((entry) => {
            map[entry.studentId] = entry.homeworkStatus;
          });
          setHomeworkMap(map);
          setIncludeHomework(true);
        } else {
          setHomeworkMap({});
          setIncludeHomework(false);
        }
      } catch (err) {
        if (fetchRequestRef.current !== requestId) return;
        setIsEditingAttendance(false);
        setSelection(new Set(list.map((student) => student.id)));
        setViewOnlyMode(false);
        setError(err instanceof Error ? err.message : "Failed to load existing attendance.");
      } finally {
        if (fetchRequestRef.current === requestId) setLoadingExisting(false);
      }
    },
    [base],
  );

  useEffect(() => {
    if (!visible) return;
    const date = initialDate || todayIso();
    setAttendanceDate(date);
    setReviewMode(false);
    setViewOnlyMode(false);
    setIsEditingAttendance(false);
    setSearchQ("");
    setIncludeLearningAssessment(false);
    setIncludeHomework(false);
    setLearningAssessmentMap({});
    setHomeworkMap({});
    setError(null);
    setSelection(new Set(studentsRef.current.map((student) => student.id)));
    void loadExistingAttendance(date);
  }, [visible, initialDate, loadExistingAttendance]);

  const enrolled = students;
  const filteredStudents = enrolled.filter(
    (student) =>
      student.name.toLowerCase().includes(searchQ.trim().toLowerCase()) ||
      (student.studentId || "").includes(searchQ.trim()),
  );
  const presentStudents = enrolled.filter((student) => selection.has(student.id));
  const absentStudents = enrolled.filter((student) => !selection.has(student.id));

  const toggleStudent = (id: string, checked: boolean) => {
    setSelection((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const handleConfirm = async () => {
    setSaving(true);
    setError(null);
    try {
      const body: Record<string, unknown> = {
        date: attendanceDate,
        studentStatuses: enrolled.map((student) => ({
          studentId: student.id,
          status: selection.has(student.id) ? "Present" : "Absent",
        })),
      };
      if (includeLearningAssessment) {
        body.learningAssessments = enrolled.map((student) => ({
          studentId: student.id,
          canRead: Boolean(learningAssessmentMap[student.id]),
        }));
      }
      if (includeHomework) {
        body.homework = enrolled.map((student) => ({
          studentId: student.id,
          status: homeworkMap[student.id] || "NO_HOMEWORK",
        }));
      }
      await api.post(`${base}/attendance`, body);
      await onSaved(isEditingAttendance);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "An error occurred while marking attendance.",
      );
    } finally {
      setSaving(false);
    }
  };

  const title = viewOnlyMode
    ? "Review Marked Attendance"
    : isEditingAttendance
      ? "Edit Attendance"
      : "Bulk Mark Attendance";

  const footer = loadingExisting ? undefined : viewOnlyMode ? undefined : reviewMode ? (
    <View style={styles.footer}>
      {canEdit ? (
        <TouchableOpacity
          activeOpacity={0.8}
          disabled={saving}
          onPress={() => void handleConfirm()}
          style={[styles.primaryBtn, saving && { opacity: 0.55 }]}
        >
          {saving ? <ActivityIndicator size="small" color="#ffffff" /> : null}
          <Text style={styles.primaryBtnText}>
            {saving
              ? "Saving..."
              : isEditingAttendance
                ? "Update Attendance"
                : "Mark Attendance"}
          </Text>
        </TouchableOpacity>
      ) : null}
      <TouchableOpacity
        activeOpacity={0.75}
        disabled={saving}
        onPress={() => setReviewMode(false)}
        style={styles.secondaryBtn}
      >
        <Text style={styles.secondaryBtnText}>Back</Text>
      </TouchableOpacity>
    </View>
  ) : (
    <View style={styles.footer}>
      <TouchableOpacity
        activeOpacity={0.8}
        disabled={!attendanceDate}
        onPress={() => setReviewMode(true)}
        style={[styles.primaryBtn, !attendanceDate && { opacity: 0.5 }]}
      >
        <Text style={styles.primaryBtnText}>Review Attendance</Text>
      </TouchableOpacity>
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={onClose}
        style={styles.secondaryBtn}
      >
        <Text style={styles.secondaryBtnText}>Cancel</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <WebModal
      visible={visible}
      title={title}
      icon="event-available"
      onClose={onClose}
      footer={footer}
    >
      {error ? (
        <View style={styles.errorBox}>
          <MaterialIcons name="error-outline" size={17} color={EDU.error} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {loadingExisting ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator color={EDU.primary} />
          <Text style={styles.loadingText}>Loading attendance...</Text>
        </View>
      ) : viewOnlyMode ? (
        <View style={styles.stack}>
          <View style={styles.dateHeader}>
            <Text style={styles.dateHeading}>Date: {formatDate(attendanceDate)}</Text>
            <TouchableOpacity
              onPress={() => setViewOnlyMode(false)}
              style={styles.editPill}
            >
              <Text style={styles.editPillText}>Edit Attendance</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.twoCols}>
            <SummaryList
              title={`Present (${presentStudents.length})`}
              tone="present"
              students={presentStudents}
            />
            <SummaryList
              title={`Absent (${absentStudents.length})`}
              tone="absent"
              students={absentStudents}
            />
          </View>

          {includeLearningAssessment &&
          Object.keys(learningAssessmentMap).length > 0 ? (
            <View style={styles.summaryBox}>
              <Text style={styles.summaryBoxTitle}>Learning Assessment — Can Read</Text>
              <View style={styles.readGrid}>
                {enrolled.map((student) => (
                  <View key={student.id} style={styles.readRow}>
                    <Text
                      style={[
                        styles.readMark,
                        { color: learningAssessmentMap[student.id] ? EDU.primary : EDU.onSurfaceVariant },
                      ]}
                    >
                      {learningAssessmentMap[student.id] ? "✓" : "✗"}
                    </Text>
                    <Text style={styles.readName} numberOfLines={1}>
                      {student.name}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {includeHomework && Object.keys(homeworkMap).length > 0 ? (
            <View style={styles.summaryBox}>
              <Text style={styles.summaryBoxTitle}>Homework Status</Text>
              <View style={styles.homeworkSummaryGrid}>
                {enrolled.map((student) => {
                  const hw = homeworkMap[student.id];
                  const label =
                    hw === "DONE" ? "Done" : hw === "NOT_DONE" ? "Not Done" : "No HW";
                  const color =
                    hw === "DONE"
                      ? EDU.primary
                      : hw === "NOT_DONE"
                        ? EDU.error
                        : EDU.onSurfaceVariant;
                  return (
                    <View key={student.id} style={styles.hwSummaryItem}>
                      <Text style={[styles.hwSummaryLabel, { color }]}>{label}</Text>
                      <Text style={styles.hwSummaryName} numberOfLines={1}>
                        {student.name}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}

          <View style={styles.viewOnlyFooter}>
            <TouchableOpacity
              onPress={onClose}
              style={styles.secondaryBtnSmall}
            >
              <Text style={styles.secondaryBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : reviewMode ? (
        <View style={styles.stack}>
          <Text style={styles.reviewHeading}>
            Review Attendance - {formatDate(attendanceDate)}
          </Text>
          <View style={styles.twoCols}>
            <SummaryList
              title={`Present (${presentStudents.length})`}
              tone="present"
              students={presentStudents}
            />
            <SummaryList
              title={`Absent (${absentStudents.length})`}
              tone="absent"
              students={absentStudents}
            />
          </View>

          {includeLearningAssessment ? (
            <View style={styles.summaryBox}>
              <Text style={styles.summaryBoxTitle}>Learning Assessment</Text>
              <Text style={styles.summaryBoxText}>
                Can Read:{" "}
                {Object.values(learningAssessmentMap).filter((value) => value === true).length}{" "}
                of {enrolled.length} students · Cannot Read:{" "}
                {Object.values(learningAssessmentMap).filter((value) => value === false).length}{" "}
                of {enrolled.length}
              </Text>
            </View>
          ) : null}

          {includeHomework ? (
            <View style={styles.summaryBox}>
              <Text style={styles.summaryBoxTitle}>Homework</Text>
              <Text style={styles.summaryBoxText}>
                Done:{" "}
                {Object.values(homeworkMap).filter((value) => value === "DONE").length}
                {"   "}Not Done:{" "}
                {Object.values(homeworkMap).filter((value) => value === "NOT_DONE").length}
                {"   "}No Homework:{" "}
                {Object.values(homeworkMap).filter((value) => value === "NO_HOMEWORK").length}
              </Text>
            </View>
          ) : null}
        </View>
      ) : (
        <View style={styles.stack}>
          <WebDateField
            label="Attendance Date"
            required
            value={attendanceDate}
            onChange={(next) => {
              setAttendanceDate(next);
              setReviewMode(false);
              setViewOnlyMode(false);
              void loadExistingAttendance(next);
            }}
          />

          <Text style={styles.helperText}>
            All students are marked present by default. Uncheck the students who
            are absent.
          </Text>

          <TextInput
            value={searchQ}
            onChangeText={setSearchQ}
            placeholder="Search enrolled students..."
            placeholderTextColor="rgba(61,73,69,0.6)"
            style={styles.searchInput}
          />

          <View style={styles.selectionActions}>
            <TouchableOpacity
              onPress={() => setSelection(new Set(enrolled.map((student) => student.id)))}
            >
              <Text style={styles.actionLink}>Mark All Present</Text>
            </TouchableOpacity>
            <Text style={styles.separator}>|</Text>
            <TouchableOpacity onPress={() => setSelection(new Set())}>
              <Text style={styles.actionLink}>Mark All Absent</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.selectionCount}>
            {selection.size} present / {enrolled.length - selection.size} absent
          </Text>

          <View style={styles.studentListBox}>
            {filteredStudents.length === 0 ? (
              <Text style={styles.noResults}>No enrolled students found.</Text>
            ) : (
              filteredStudents.map((student) => {
                const checked = selection.has(student.id);
                return (
                  <Pressable
                    key={student.id}
                    onPress={() => toggleStudent(student.id, !checked)}
                    style={styles.studentRow}
                  >
                    <MaterialIcons
                      name={checked ? "check-box" : "check-box-outline-blank"}
                      size={22}
                      color={checked ? EDU.primary : EDU.outline}
                    />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.studentName}>{student.name}</Text>
                      <Text style={styles.studentMeta}>
                        {student.studentId} • Grade {student.grade}
                      </Text>
                    </View>
                  </Pressable>
                );
              })
            )}
          </View>

          <View style={styles.optionBox}>
            <Pressable
              onPress={() => {
                const next = !includeLearningAssessment;
                setIncludeLearningAssessment(next);
                if (!next) setLearningAssessmentMap({});
              }}
              style={styles.toggleRow}
            >
              <MaterialIcons
                name={includeLearningAssessment ? "check-box" : "check-box-outline-blank"}
                size={22}
                color={includeLearningAssessment ? EDU.secondary : EDU.outline}
              />
              <Text style={styles.toggleTitle}>Mark Learning Assessment</Text>
            </Pressable>
            <Text style={styles.toggleHint}>— &quot;Was the student able to read?&quot;</Text>

            {includeLearningAssessment ? (
              <View style={{ marginTop: 10 }}>
                <View style={styles.bulkLinks}>
                  <TouchableOpacity
                    onPress={() => {
                      const map: Record<string, boolean> = {};
                      enrolled.forEach((student) => {
                        map[student.id] = true;
                      });
                      setLearningAssessmentMap(map);
                    }}
                  >
                    <Text style={styles.actionLink}>Mark All: Can Read</Text>
                  </TouchableOpacity>
                  <Text style={styles.separator}>|</Text>
                  <TouchableOpacity
                    onPress={() => {
                      const map: Record<string, boolean> = {};
                      enrolled.forEach((student) => {
                        map[student.id] = false;
                      });
                      setLearningAssessmentMap(map);
                    }}
                  >
                    <Text style={[styles.actionLink, { color: EDU.error }]}>
                      Mark All: Cannot Read
                    </Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.bulkCount}>
                  {Object.values(learningAssessmentMap).filter((value) => value === true).length}{" "}
                  can read
                </Text>
                <View style={styles.checkGrid}>
                  {enrolled.map((student) => {
                    const checked = Boolean(learningAssessmentMap[student.id]);
                    return (
                      <Pressable
                        key={student.id}
                        onPress={() =>
                          setLearningAssessmentMap((prev) => ({
                            ...prev,
                            [student.id]: !checked,
                          }))
                        }
                        style={styles.checkGridItem}
                      >
                        <MaterialIcons
                          name={checked ? "check-box" : "check-box-outline-blank"}
                          size={20}
                          color={checked ? EDU.secondary : EDU.outline}
                        />
                        <Text style={styles.checkGridName} numberOfLines={1}>
                          {student.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}
          </View>

          <View style={styles.optionBox}>
            <Pressable
              onPress={() => {
                const next = !includeHomework;
                setIncludeHomework(next);
                if (!next) setHomeworkMap({});
              }}
              style={styles.toggleRow}
            >
              <MaterialIcons
                name={includeHomework ? "check-box" : "check-box-outline-blank"}
                size={22}
                color={includeHomework ? EDU.secondary : EDU.outline}
              />
              <Text style={styles.toggleTitle}>Mark Homework</Text>
            </Pressable>

            {includeHomework ? (
              <View style={{ marginTop: 10 }}>
                <View style={styles.bulkLinks}>
                  <TouchableOpacity
                    onPress={() =>
                      setHomeworkMap(
                        Object.fromEntries(enrolled.map((student) => [student.id, "DONE"])),
                      )
                    }
                  >
                    <Text style={styles.actionLink}>All: Done</Text>
                  </TouchableOpacity>
                  <Text style={styles.separator}>|</Text>
                  <TouchableOpacity
                    onPress={() =>
                      setHomeworkMap(
                        Object.fromEntries(enrolled.map((student) => [student.id, "NOT_DONE"])),
                      )
                    }
                  >
                    <Text style={[styles.actionLink, { color: EDU.error }]}>All: Not Done</Text>
                  </TouchableOpacity>
                  <Text style={styles.separator}>|</Text>
                  <TouchableOpacity
                    onPress={() =>
                      setHomeworkMap(
                        Object.fromEntries(
                          enrolled.map((student) => [student.id, "NO_HOMEWORK"]),
                        ),
                      )
                    }
                  >
                    <Text style={[styles.actionLink, { color: EDU.onSurfaceVariant }]}>
                      All: No Homework
                    </Text>
                  </TouchableOpacity>
                </View>

                {enrolled.map((student) => {
                  const hw = homeworkMap[student.id] || "NO_HOMEWORK";
                  return (
                    <View key={student.id} style={styles.homeworkRow}>
                      <Text style={styles.homeworkName} numberOfLines={1}>
                        {student.name}
                      </Text>
                      <View style={styles.hwChips}>
                        {[
                          { key: "NO_HOMEWORK", label: "No HW" },
                          { key: "DONE", label: "Done" },
                          { key: "NOT_DONE", label: "Not Done" },
                        ].map((option) => {
                          const active = hw === option.key;
                          return (
                            <TouchableOpacity
                              key={option.key}
                              onPress={() =>
                                setHomeworkMap((prev) => ({
                                  ...prev,
                                  [student.id]: option.key,
                                }))
                              }
                              style={[styles.hwChip, active && styles.hwChipActive]}
                            >
                              <Text
                                style={[
                                  styles.hwChipText,
                                  active && styles.hwChipTextActive,
                                ]}
                              >
                                {option.label}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : null}
          </View>
        </View>
      )}
    </WebModal>
  );
}

function SummaryList({
  title,
  tone,
  students,
}: {
  title: string;
  tone: "present" | "absent";
  students: AttendanceStudent[];
}) {
  return (
    <View style={styles.summaryBox}>
      <Text
        style={[
          styles.summaryBoxTitle,
          { color: tone === "present" ? EDU.primary : EDU.error },
        ]}
      >
        {title}
      </Text>
      {students.length === 0 ? (
        <Text style={styles.summaryEmpty}>None</Text>
      ) : (
        students.map((student) => (
          <Text key={student.id} style={styles.summaryStudent}>
            • {student.name}
          </Text>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  loadingBox: { alignItems: "center", paddingVertical: 34, gap: 8 },
  loadingText: { fontSize: 12.5, color: EDU.onSurfaceVariant },
  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: EDU.errorContainer,
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  errorText: { flex: 1, fontSize: 12, lineHeight: 17, color: EDU.onErrorContainer },
  footer: { gap: 8 },
  primaryBtn: {
    minHeight: 40,
    borderRadius: 999,
    backgroundColor: EDU.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingHorizontal: 16,
  },
  primaryBtnText: { fontSize: 14, fontWeight: "700", color: "#ffffff" },
  secondaryBtn: {
    minHeight: 40,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    backgroundColor: EDU.surfaceContainerLowest,
  },
  secondaryBtnSmall: {
    minHeight: 36,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
    alignSelf: "flex-end",
  },
  secondaryBtnText: { fontSize: 14, fontWeight: "600", color: EDU.onSurface },
  dateHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(188,202,196,0.25)",
  },
  dateHeading: { flex: 1, fontSize: 16, fontWeight: "700", color: EDU.onSurface },
  reviewHeading: { fontSize: 16, fontWeight: "700", color: EDU.onSurface },
  editPill: {
    borderRadius: 999,
    backgroundColor: "rgba(0,104,87,0.1)",
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  editPillText: { fontSize: 13, fontWeight: "700", color: EDU.primary },
  twoCols: { flexDirection: "row", gap: 10 },
  summaryBox: {
    flex: 1,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.4)",
    borderRadius: 8,
    padding: 10,
    backgroundColor: EDU.surfaceContainerLow,
  },
  summaryBoxTitle: {
    fontSize: 12.5,
    fontWeight: "700",
    marginBottom: 7,
    paddingBottom: 7,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(188,202,196,0.25)",
    color: EDU.secondary,
  },
  summaryBoxText: { fontSize: 12.5, lineHeight: 19, color: EDU.onSurfaceVariant },
  summaryEmpty: { fontSize: 12, color: EDU.onSurfaceVariant, fontStyle: "italic" },
  summaryStudent: {
    fontSize: 12.5,
    lineHeight: 19,
    color: EDU.onSurfaceVariant,
  },
  readGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  readRow: { width: "47%", flexDirection: "row", alignItems: "center", gap: 5 },
  readMark: { fontSize: 14, fontWeight: "700" },
  readName: { flex: 1, fontSize: 12.5, color: EDU.onSurfaceVariant },
  homeworkSummaryGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  hwSummaryItem: { width: "47%", flexDirection: "row", alignItems: "center", gap: 4 },
  hwSummaryLabel: { fontSize: 11, fontWeight: "700" },
  hwSummaryName: { flex: 1, fontSize: 11, color: EDU.onSurfaceVariant },
  viewOnlyFooter: {
    marginTop: 4,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(188,202,196,0.25)",
  },
  helperText: { fontSize: 13, lineHeight: 19, color: EDU.onSurfaceVariant },
  searchInput: {
    minHeight: 40,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13.5,
    color: EDU.onSurface,
    backgroundColor: EDU.surface,
  },
  selectionActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  actionLink: { fontSize: 13, fontWeight: "600", color: EDU.primary },
  separator: { fontSize: 13, color: EDU.onSurfaceVariant },
  selectionCount: { fontSize: 13, fontWeight: "700", color: EDU.onSurface },
  studentListBox: {
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.45)",
    borderRadius: 8,
    padding: 6,
  },
  studentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 8,
  },
  studentName: { fontSize: 13.5, fontWeight: "600", color: EDU.onSurface },
  studentMeta: { fontSize: 11.5, color: EDU.onSurfaceVariant, marginTop: 1 },
  noResults: {
    paddingVertical: 14,
    textAlign: "center",
    fontSize: 12.5,
    color: EDU.onSurfaceVariant,
  },
  optionBox: {
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.45)",
    borderRadius: 8,
    padding: 12,
  },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  toggleTitle: { fontSize: 13.5, fontWeight: "600", color: EDU.onSurface },
  toggleHint: {
    marginTop: 2,
    marginLeft: 30,
    fontSize: 11.5,
    color: EDU.onSurfaceVariant,
  },
  bulkLinks: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 7 },
  bulkCount: {
    marginTop: 5,
    fontSize: 11.5,
    color: EDU.onSurfaceVariant,
  },
  checkGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 8,
  },
  checkGridItem: {
    width: "47%",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 3,
  },
  checkGridName: { flex: 1, fontSize: 12, color: EDU.onSurfaceVariant },
  homeworkRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(188,202,196,0.18)",
  },
  homeworkName: { flex: 1, fontSize: 12.5, color: EDU.onSurfaceVariant },
  hwChips: { flexDirection: "row", gap: 4 },
  hwChip: {
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 3,
    backgroundColor: EDU.surface,
  },
  hwChipActive: { backgroundColor: EDU.primary, borderColor: EDU.primary },
  hwChipText: { fontSize: 10.5, fontWeight: "600", color: EDU.onSurfaceVariant },
  hwChipTextActive: { color: "#ffffff" },
});
