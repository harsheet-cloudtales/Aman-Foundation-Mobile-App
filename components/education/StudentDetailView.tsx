import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ErrorNotice, LoadingState, StackScreen } from "@/components/ui/kit";
import { PhotoLightbox } from "@/components/ui/PhotoLightbox";
import { Avatar } from "@/components/ui/Avatar";
import { api } from "@/lib/api";
import {
  deriveAcademicStatus,
  getAcademicStatusColors,
} from "@/lib/education/academicStatus";
import {
  buildLevelSnapshot,
  displayLevel,
  summarizeFormLevels,
} from "@/lib/education/assessmentLevels";
import { currentSession, deriveSession } from "@/lib/education/assessmentOptions";
import type { DirectoryUnit } from "@/lib/education/students";
import { errorMessage, formatDate } from "@/lib/format";
import { resolveMediaUrl } from "@/lib/media";
import { normalizeRoleCode } from "@/lib/roles";
import { useAuth } from "@/lib/useAuth";
import { MaterialIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { EducationSelect } from "./EducationSelect";
import { EDU, EDU_SHADOW, EDU_SHADOW_LG } from "./educationTheme";
import { AssessmentFormModal } from "./student-detail/AssessmentFormModal";
import { AssessmentTemplatesModal } from "./student-detail/AssessmentTemplatesModal";
import { AssignUnitModal } from "./student-detail/AssignUnitModal";
import { DateRangeFilter } from "./student-detail/DateRangeFilter";
import {
  DetailActionButton,
  DetailCard,
  DetailFieldGrid,
  Pill,
  detailStyles,
  type DetailField,
} from "./student-detail/DetailUI";
import { EditStudentModal } from "./student-detail/EditStudentModal";
import { LinkParentsModal } from "./student-detail/LinkParentsModal";
import { TransitionModal, type TransitionFormState } from "./student-detail/TransitionModal";
import type {
  AssessmentFormRecord,
  AssessmentTemplateState,
  AttendanceLog,
  StudentDetailRecord,
  TransitionRecord,
} from "./student-detail/types";

type ConfirmTarget =
  | { kind: "deleteStudent" }
  | { kind: "migrate" }
  | { kind: "deleteAssessment"; id: string }
  | { kind: "deleteTransition"; id: string }
  | null;

type ToastTone = "success" | "error" | "info";

const ASSESSMENT_PAGE_SIZE = 5;

const TRANSITION_STATUS_STYLES: Record<
  string,
  { label: string; backgroundColor: string; color: string }
> = {
  CONTINUING_EDUCATION: {
    label: "Continuing Education",
    backgroundColor: "rgba(0,104,87,0.1)",
    color: EDU.primary,
  },
  ENROLLED_COLLEGE: {
    label: "Enrolled in College",
    backgroundColor: "rgba(150,73,0,0.1)",
    color: EDU.secondary,
  },
  WORKING: {
    label: "Working",
    backgroundColor: "rgba(86,93,95,0.1)",
    color: EDU.tertiary,
  },
  DROPOUT: {
    label: "Dropout",
    backgroundColor: "rgba(186,26,26,0.1)",
    color: EDU.error,
  },
  OTHER: {
    label: "Other",
    backgroundColor: EDU.surfaceContainer,
    color: EDU.onSurfaceVariant,
  },
};

const HOMEWORK_STATUS_STYLES: Record<
  string,
  { label: string; backgroundColor: string; color: string }
> = {
  DONE: {
    label: "Done",
    backgroundColor: "rgba(0,104,87,0.1)",
    color: EDU.primary,
  },
  NOT_DONE: {
    label: "Not Done",
    backgroundColor: "rgba(186,26,26,0.1)",
    color: EDU.error,
  },
  NO_HOMEWORK: {
    label: "No HW",
    backgroundColor: EDU.surfaceContainer,
    color: EDU.onSurfaceVariant,
  },
};

function toLocalDateKey(value?: string | Date | null) {
  const date = value ? new Date(value) : new Date(NaN);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

function inDateRange(value: unknown, from: string, to: string) {
  if (!from && !to) return true;
  const key = toLocalDateKey(value as string);
  if (!key) return true;
  if (from && key < from) return false;
  if (to && key > to) return false;
  return true;
}

const MONTH_INDEX: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function parseMonthYear(monthStr?: string | null, fallbackYear?: number | null) {
  if (!monthStr) return "";
  const str = String(monthStr).trim();
  let year: number | null = null;
  let month: number | null = null;
  const yearMatch = str.match(/\b(20\d{2})\b/);
  if (yearMatch) year = parseInt(yearMatch[1], 10);
  const isoMatch = str.match(/\b(20\d{2})-(\d{1,2})\b/);
  if (isoMatch) {
    year = parseInt(isoMatch[1], 10);
    month = parseInt(isoMatch[2], 10);
  } else {
    const nameMatch = str.match(/[A-Za-z]{3,}/);
    if (nameMatch) {
      const key = nameMatch[0].slice(0, 3).toLowerCase();
      if (MONTH_INDEX[key]) month = MONTH_INDEX[key];
    }
  }
  if (!month) return "";
  if (!year) year = fallbackYear || new Date().getFullYear();
  return `${year}-${String(month).padStart(2, "0")}`;
}

function sortAttendanceLogs(logs: AttendanceLog[]) {
  return logs
    .map((log, index) => ({
      ...log,
      monthKey: parseMonthYear(log.month, null),
      originalIndex: index,
    }))
    .sort((a, b) => {
      if (a.monthKey && b.monthKey && a.monthKey !== b.monthKey) {
        return a.monthKey.localeCompare(b.monthKey);
      }
      if (a.monthKey && !b.monthKey) return -1;
      if (!a.monthKey && b.monthKey) return 1;
      return a.originalIndex - b.originalIndex;
    });
}

export default function StudentDetailView({
  kind,
}: {
  kind: "school" | "after-school";
}) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { can, user } = useAuth();
  const isAfterSchool = kind === "after-school";

  const pageKey = isAfterSchool
    ? "education-after-school-students"
    : "education-students";
  const baseEndpoint = isAfterSchool
    ? "/api/after-school-students"
    : "/api/students";
  const assessmentApiBase = isAfterSchool
    ? "/api/after-school-assessment-forms"
    : "/api/assessment-forms";
  const unitEndpoint = isAfterSchool ? "/api/after-school-centres" : "/api/schools";
  const unitDetailPrefix = isAfterSchool ? "/centre" : "/school";
  const directoryRoute = isAfterSchool
    ? "/after-school-students"
    : "/education_students_module";

  const studentEndpoint = id ? `${baseEndpoint}/${id}` : baseEndpoint;
  const photoEndpoint = `${studentEndpoint}/photo`;
  const transitionsEndpoint = `${studentEndpoint}/transitions`;
  const assessmentFormsEndpoint = `${studentEndpoint}/assessment-forms`;

  const [student, setStudent] = useState<StudentDetailRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);

  const [templates, setTemplates] = useState<AssessmentTemplateState>({
    flnCategories: [],
    selQuestions: [],
    subjectTemplates: [],
  });

  const [modal, setModal] = useState<
    | "edit"
    | "unit"
    | "assessment_form"
    | "assessment_templates"
    | "transition"
    | "linkBeneficiary"
    | null
  >(null);
  const [editingForm, setEditingForm] = useState<AssessmentFormRecord | null>(null);
  const [editingTransition, setEditingTransition] = useState<TransitionRecord | null>(
    null,
  );
  const [availableUnits, setAvailableUnits] = useState<DirectoryUnit[]>([]);

  const [selectedAttendanceLogId, setSelectedAttendanceLogId] = useState<string | null>(
    null,
  );

  const [assessmentTypeFilter, setAssessmentTypeFilter] = useState("");
  const [assessmentSessionFilter, setAssessmentSessionFilter] = useState("");
  const [assessmentDateFrom, setAssessmentDateFrom] = useState("");
  const [assessmentDateTo, setAssessmentDateTo] = useState("");
  const [assessmentPage, setAssessmentPage] = useState(1);

  const [learningDateFrom, setLearningDateFrom] = useState("");
  const [learningDateTo, setLearningDateTo] = useState("");
  const [homeworkDateFrom, setHomeworkDateFrom] = useState("");
  const [homeworkDateTo, setHomeworkDateTo] = useState("");

  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget>(null);
  const [toast, setToast] = useState<{ message: string; tone: ToastTone } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadRequestRef = useRef(0);

  const notify = useCallback((message: string, tone: ToastTone = "info") => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, tone });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3500);
  }, []);

  useEffect(
    () => () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    },
    [],
  );

  const loadStudent = useCallback(
    async (silent = false) => {
      if (!id) {
        setLoading(false);
        setError("Student not found.");
        return;
      }
      const requestId = loadRequestRef.current + 1;
      loadRequestRef.current = requestId;
      if (!silent) setLoading(true);
      setError(null);
      try {
        const response = await api.get<{
          success: boolean;
          data?: StudentDetailRecord;
          error?: string;
        }>(studentEndpoint);
        if (loadRequestRef.current !== requestId) return;
        if (!response.success || !response.data) {
          throw new Error(response.error || "Student not found");
        }
        setStudent(response.data);
      } catch (err) {
        if (loadRequestRef.current !== requestId) return;
        setError(errorMessage(err, "Could not load student."));
      } finally {
        if (loadRequestRef.current === requestId) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [id, studentEndpoint],
  );

  useEffect(() => {
    void loadStudent(false);
  }, [loadStudent]);

  const loadTemplates = useCallback(async () => {
    try {
      const requests: Promise<any>[] = [
        api.get("/api/assessment-templates/fln-categories"),
        api.get("/api/assessment-templates/subjects?includeArchived=1"),
      ];
      if (!isAfterSchool) {
        requests.push(api.get("/api/assessment-templates/sel-questions"));
      }
      const [flnRes, subjRes, selRes] = await Promise.all(requests);
      setTemplates({
        flnCategories: flnRes?.success ? flnRes.data || [] : [],
        subjectTemplates: subjRes?.success ? subjRes.data || [] : [],
        selQuestions: !isAfterSchool && selRes?.success ? selRes.data || [] : [],
      });
    } catch (err) {
      console.error("Failed to load assessment templates:", err);
    }
  }, [isAfterSchool]);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  const handleRefresh = () => {
    setRefreshing(true);
    void loadStudent(true);
  };

  const handlePhotoUpload = async () => {
    if (uploadingPhoto) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      notify("Library access is needed to upload a photo.", "error");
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
    setUploadingPhoto(true);
    try {
      const body = new FormData();
      body.append("photo", {
        uri: asset.uri,
        name: asset.fileName || `student-${Date.now()}.jpg`,
        type: asset.mimeType || "image/jpeg",
      } as unknown as Blob);
      const response = await api.upload<{ success?: boolean; error?: string }>(
        photoEndpoint,
        body,
      );
      if (response?.success === false) {
        throw new Error(response.error || "Failed to upload photo");
      }
      await loadStudent(true);
      notify("Photo updated", "success");
    } catch (err) {
      notify(errorMessage(err, "Error uploading photo"), "error");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleOpenAssign = async () => {
    try {
      const response = await api.get<{ success: boolean; data?: DirectoryUnit[] }>(
        unitEndpoint,
      );
      setAvailableUnits(response.data || []);
      setModal("unit");
    } catch (err) {
      notify(errorMessage(err, "Could not load assignments."), "error");
    }
  };

  const handleAssignUnit = async (unitId: string | null) => {
    try {
      await api.patch(
        studentEndpoint,
        isAfterSchool ? { centreId: unitId } : { schoolId: unitId },
      );
      await loadStudent(true);
      setModal(null);
      notify(isAfterSchool ? "Centre updated" : "School updated", "success");
    } catch (err) {
      throw new Error(errorMessage(err, "Failed to update assignment"));
    }
  };

  const handleUnlinkBeneficiary = async () => {
    try {
      await api.patch(studentEndpoint, { beneficiaryId: null });
      await loadStudent(true);
      notify("Parents unlinked", "success");
    } catch (err) {
      notify(errorMessage(err, "Failed to unlink parents"), "error");
    }
  };

  const handleNewAssessment = async () => {
    await loadTemplates();
    setEditingForm(null);
    setModal("assessment_form");
  };

  const handleEditAssessment = async (form: AssessmentFormRecord) => {
    await loadTemplates();
    setEditingForm(form);
    setModal("assessment_form");
  };

  const handleSaveAssessment = async (payload: Record<string, unknown>) => {
    if (editingForm) {
      const response = await api.put<{ success?: boolean; error?: string }>(
        `${assessmentApiBase}/${editingForm.id}/responses`,
        payload,
      );
      if (response?.success === false) {
        throw new Error(response.error || "Failed to save assessment form");
      }
    } else {
      const response = await api.post<{ success?: boolean; error?: string }>(
        assessmentFormsEndpoint,
        payload,
      );
      if (response?.success === false) {
        throw new Error(response.error || "Failed to save assessment form");
      }
    }
    await loadStudent(true);
  };

  const handleSaveTransition = async (form: TransitionFormState) => {
    try {
      if (editingTransition) {
        const response = await api.put<{ success?: boolean; error?: string }>(
          transitionsEndpoint,
          { transitionId: editingTransition.id, ...form },
        );
        if (response?.success === false) {
          throw new Error(response.error || "Failed to save transition");
        }
      } else {
        const response = await api.post<{ success?: boolean; error?: string }>(
          transitionsEndpoint,
          { ...form },
        );
        if (response?.success === false) {
          throw new Error(response.error || "Failed to save transition");
        }
      }
      await loadStudent(true);
    } catch (err) {
      throw new Error(errorMessage(err, "Failed to save transition"));
    }
  };

  const handleConfirmAction = async () => {
    const target = confirmTarget;
    if (!target || !id) return;
    try {
      if (target.kind === "deleteStudent") {
        const response = await api.del<{ success?: boolean; error?: string }>(
          studentEndpoint,
        );
        if (response?.success === false) {
          throw new Error(response.error || "Failed to delete student");
        }
        notify("Student deleted successfully", "success");
        router.replace(directoryRoute as never);
        return;
      }
      if (target.kind === "migrate") {
        await api.patch(studentEndpoint, { isMigrated: !student?.isMigrated });
        await loadStudent(true);
        return;
      }
      if (target.kind === "deleteAssessment") {
        await api.del(`${assessmentApiBase}/${target.id}`);
        await loadStudent(true);
        return;
      }
      if (target.kind === "deleteTransition") {
        await api.remove(transitionsEndpoint, { transitionId: target.id });
        await loadStudent(true);
      }
    } catch (err) {
      notify(errorMessage(err, "Action failed"), "error");
    }
  };

  const goToDirectory = () => {
    router.replace(directoryRoute as never);
  };

  const screenTitle = isAfterSchool ? "After School Student" : "Student Profile";

  if (loading && !student) {
    return (
      <StackScreen title={screenTitle} onBack={() => router.back()}>
        <LoadingState label="Loading student profile..." />
      </StackScreen>
    );
  }

  if (!student) {
    return (
      <StackScreen title={screenTitle} onBack={() => router.back()}>
        <ErrorNotice
          message={error || "Student not found."}
          onRetry={() => void loadStudent(false)}
        />
      </StackScreen>
    );
  }

  const record = student;
  const unit = isAfterSchool ? record.centre : record.school;
  const attendanceLogs = record.attendanceLogs || [];
  const assessmentForms = record.assessmentForms || [];
  const learningAssessments = record.learningAssessments || [];
  const homeworkRecords = record.homeworkRecords || [];
  const transitions = record.transitions || [];

  const canEditStudent = can(pageKey, "WRITE");
  const canDelete = normalizeRoleCode(user?.roleName) === "ADMIN";
  const isFellow = normalizeRoleCode(user?.roleName) === "FELLOW";

  const academicStatus = deriveAcademicStatus(record.attendance);
  const statusColors = getAcademicStatusColors(academicStatus);

  // ── Dropout risk (same calculation as web) ────────────────────────────────
  const att = Number(record.attendance) || 0;
  const completedHW = homeworkRecords.filter(
    (entry) => entry.homeworkStatus === "DONE",
  ).length;
  const totalHW = homeworkRecords.filter(
    (entry) => entry.homeworkStatus !== "NO_HOMEWORK",
  ).length;
  const hwRate = totalHW > 0 ? (completedHW / totalHW) * 100 : 100;
  const canReadCount = learningAssessments.filter((entry) => entry.canRead).length;
  const totalLA = learningAssessments.length;

  let risk = "Low";
  let riskBg = "rgba(0,104,87,0.1)";
  let riskColor: string = EDU.primary;
  let riskBarColor: string = EDU.primary;
  const riskReasons: string[] = [];
  if (att < 60) {
    risk = att < 35 ? "High" : "Medium";
    riskBg = att < 35 ? "rgba(186,26,26,0.1)" : "rgba(202,138,4,0.1)";
    riskColor = att < 35 ? EDU.error : "#ca8a04";
    riskBarColor = att < 35 ? EDU.error : "#eab308";
  }
  const recentAtt = attendanceLogs.slice(0, 3);
  if (
    recentAtt.length >= 2 &&
    recentAtt.every((log) => Number(log.percentage) < 50)
  ) {
    riskReasons.push("Declining recent attendance");
  }
  if (totalHW > 0 && hwRate < 50) riskReasons.push("Low homework completion");
  if (totalLA > 3 && canReadCount < totalLA / 2) {
    riskReasons.push("Reading difficulty");
  }

  // ── Attendance ledger month navigation ───────────────────────────────────
  const sortedAttendanceLogs = sortAttendanceLogs(attendanceLogs);
  const selectedAttendanceIndex = sortedAttendanceLogs.findIndex(
    (log) => log.id === selectedAttendanceLogId,
  );
  const safeAttendanceIndex =
    selectedAttendanceIndex >= 0
      ? selectedAttendanceIndex
      : Math.max(0, sortedAttendanceLogs.length - 1);
  const selectedAttendanceLog = sortedAttendanceLogs[safeAttendanceIndex] || null;
  const selectAttendanceLog = (index: number) => {
    const next = sortedAttendanceLogs[index];
    if (next) setSelectedAttendanceLogId(next.id);
  };

  // ── Academic assessment filters/pagination ───────────────────────────────
  const assessmentSessions = Array.from(
    new Set(
      assessmentForms
        .filter((form) => form.date)
        .map((form) => deriveSession(form.date as string)),
    ),
  )
    .sort()
    .reverse();

  const filteredAssessmentForms = assessmentForms.filter((form) => {
    if (assessmentTypeFilter && form.assessmentType !== assessmentTypeFilter) {
      return false;
    }
    if (
      assessmentSessionFilter &&
      (!form.date || deriveSession(form.date) !== assessmentSessionFilter)
    ) {
      return false;
    }
    if (!inDateRange(form.date, assessmentDateFrom, assessmentDateTo)) return false;
    return true;
  });

  const assessmentTotalPages = Math.max(
    1,
    Math.ceil(filteredAssessmentForms.length / ASSESSMENT_PAGE_SIZE),
  );
  const safeAssessmentPage = Math.min(
    Math.max(1, assessmentPage),
    assessmentTotalPages,
  );
  const pagedAssessmentForms = filteredAssessmentForms.slice(
    (safeAssessmentPage - 1) * ASSESSMENT_PAGE_SIZE,
    safeAssessmentPage * ASSESSMENT_PAGE_SIZE,
  );

  const activeAssessmentSession =
    assessmentSessionFilter || assessmentSessions[0] || currentSession();
  const levelSnapshot = buildLevelSnapshot({
    forms: assessmentForms,
    subjectTemplates: templates.subjectTemplates,
    flnCategories: templates.flnCategories,
    session: activeAssessmentSession,
  });

  const filteredLearningAssessments = learningAssessments.filter((entry) =>
    inDateRange(entry.date, learningDateFrom, learningDateTo),
  );
  const filteredHomeworkRecords = homeworkRecords.filter((entry) =>
    inDateRange(entry.date, homeworkDateFrom, homeworkDateTo),
  );

  const resetAssessmentPage = () => setAssessmentPage(1);

  // ── Hero fields (responsive two-column grid) ─────────────────────────────
  const heroFields: DetailField[] = [
    { label: "Student ID", value: record.studentId || "—" },
    { label: "District", value: record.district || "—" },
    { label: "Email", value: record.email || "—" },
    {
      label: "Guardian",
      value: `${record.guardianName || "—"}${
        record.guardianRelation ? ` (${record.guardianRelation})` : ""
      }`,
    },
    { label: "Guardian Phone", value: record.guardianPhone || "—" },
    {
      label: "Father",
      value: `${record.fatherName || "—"}${
        record.fatherMobile ? ` · ${record.fatherMobile}` : ""
      }`,
    },
    {
      label: "Mother",
      value: `${record.motherName || "—"}${
        record.motherMobile ? ` · ${record.motherMobile}` : ""
      }`,
    },
  ];

  const ageYears = record.dob
    ? Math.floor(
        (new Date().getTime() - new Date(record.dob).getTime()) / 31557600000,
      )
    : null;

  const demographicsFields: DetailField[] = [
    { label: "Full Name", value: record.name },
    {
      label: "Age / Gender",
      value: `${ageYears !== null ? `${ageYears} Years` : "—"} / ${
        record.gender || "—"
      }`,
    },
    { label: "Enrolment Date", value: formatDate(record.enrolmentDate) },
    { label: "Primary Language", value: record.primaryLanguage || "—" },
    { label: "Grade", value: record.grade || "—" },
    { label: "Grade Group", value: record.gradeGroup || "—" },
    ...(isAfterSchool
      ? [{ label: "Assigned Fellow", value: record.fellow?.name || "—" }]
      : []),
    { label: "Home Location", value: record.address || "—" },
    { label: "State", value: record.state || "—" },
    { label: "Block", value: record.block || "—" },
    { label: "City / Village", value: record.village || "—" },
    { label: "Nearby Landmark", value: record.landmark || "—" },
    { label: "Aadhaar Number", value: record.aadharNumber || "—" },
  ];

  const levelTiles = [
    ...levelSnapshot.subjects.map((subject: any) => ({
      key: subject.id,
      title: subject.name,
      value: subject.option ? displayLevel(subject.option) : "Not assessed",
      assessed: Boolean(subject.option),
      meta: subject.phase
        ? `${subject.phase} · ${formatDate(subject.date)}`
        : null,
    })),
    {
      key: "READING_FLUENCY",
      title: "Reading Fluency",
      value: levelSnapshot.readingFluency?.level || "Not assessed",
      assessed: Boolean(levelSnapshot.readingFluency?.level),
      meta: levelSnapshot.readingFluency?.phase
        ? `${levelSnapshot.readingFluency.score}/${levelSnapshot.readingFluency.max} · ${
            levelSnapshot.readingFluency.phase
          } · ${formatDate(levelSnapshot.readingFluency.date)}`
        : null,
    },
  ];

  const tileRows: (typeof levelTiles)[] = [];
  for (let index = 0; index < levelTiles.length; index += 2) {
    tileRows.push(levelTiles.slice(index, index + 2));
  }

  const linkageFellows = unit?.fellows || [];

  const confirmConfig = (() => {
    if (!confirmTarget) return { title: "", message: "", confirmText: "Confirm" };
    if (confirmTarget.kind === "deleteStudent") {
      return {
        title: "Delete Student",
        message: `Are you sure you want to permanently delete ${record.name} and all of their records? This cannot be undone.`,
        confirmText: "Delete",
      };
    }
    if (confirmTarget.kind === "migrate") {
      return {
        title: record.isMigrated ? "Unmark as Migrated" : "Mark as Migrated",
        message: record.isMigrated
          ? "Are you sure you want to unmark this student as migrated?"
          : "Are you sure you want to mark this student as migrated?",
        confirmText: record.isMigrated ? "Unmark" : "Mark as Migrated",
      };
    }
    if (confirmTarget.kind === "deleteAssessment") {
      return {
        title: "Delete Assessment Form",
        message: "Delete this assessment form?",
        confirmText: "Delete",
      };
    }
    return {
      title: "Delete Transition Record",
      message: "Delete this transition record?",
      confirmText: "Delete",
    };
  })();

  const riskBorderColor =
    risk === "High"
      ? "rgba(186,26,26,0.3)"
      : risk === "Medium"
        ? "rgba(202,138,4,0.3)"
        : "rgba(188,202,196,0.1)";

  const resolvedPhoto = resolveMediaUrl(record.photoUrl);

  const toastOverlay = toast ? (
    <View pointerEvents="none" style={styles.toastWrap}>
      <View style={styles.toast}>
        <MaterialIcons
          name={
            toast.tone === "success"
              ? "check-circle"
              : toast.tone === "error"
                ? "error-outline"
                : "info-outline"
          }
          size={18}
          color={
            toast.tone === "success"
              ? "#7cf8da"
              : toast.tone === "error"
                ? "#ffdad6"
                : "#ffffff"
          }
        />
        <Text style={styles.toastText}>{toast.message}</Text>
      </View>
    </View>
  ) : null;

  return (
    <StackScreen
      title={screenTitle}
      subtitle={record.name}
      onBack={() => router.back()}
      refreshing={refreshing}
      onRefresh={handleRefresh}
      overlay={toastOverlay}
    >
      <TouchableOpacity
        style={styles.backLink}
        onPress={goToDirectory}
        activeOpacity={0.7}
      >
        <MaterialIcons name="arrow-back" size={16} color={EDU.slate500} />
        <Text style={styles.backLinkText}>
          {isAfterSchool
            ? "Back to After-School Students Directory"
            : "Back to Students Directory"}
        </Text>
      </TouchableOpacity>

      {error ? (
        <View style={{ marginBottom: 16 }}>
          <ErrorNotice message={error} onRetry={() => void loadStudent(true)} />
        </View>
      ) : null}

      {/* Hero */}
      <View style={styles.heroCard}>
        <View style={styles.heroAccent} pointerEvents="none" />

        <View style={styles.heroIdentityRow}>
          <View style={styles.avatarFrame}>
            <TouchableOpacity
              activeOpacity={0.8}
              disabled={!resolvedPhoto}
              onPress={() => resolvedPhoto && setLightboxPhoto(resolvedPhoto)}
            >
              <Avatar
                src={record.photoUrl}
                name={record.name}
                size={88}
                fontSize={36}
                backgroundColor={EDU.primaryContainer}
                color={EDU.onPrimaryContainer}
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.cameraBadge}
              onPress={() => void handlePhotoUpload()}
              disabled={uploadingPhoto}
              activeOpacity={0.8}
              accessibilityLabel="Upload photo"
            >
              {uploadingPhoto ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <MaterialIcons name="photo-camera" size={18} color="#ffffff" />
              )}
            </TouchableOpacity>
          </View>

          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.heroNameRow}>
              <Text style={styles.heroName}>{record.name}</Text>
              <Pill
                label={academicStatus}
                backgroundColor={statusColors.backgroundColor}
                color={statusColors.color}
              />
              {!isAfterSchool && record.isMigrated ? (
                <Pill
                  label="Migrated"
                  backgroundColor={EDU.surfaceVariant}
                  color={EDU.onSurfaceVariant}
                />
              ) : null}
            </View>
            <View style={styles.heroUnitRow}>
              <MaterialIcons name="school" size={15} color={EDU.primary} />
              <Text style={styles.heroUnitText}>
                {unit?.name || "Unassigned"} • {record.grade}
              </Text>
            </View>
          </View>
        </View>

        {canEditStudent || canDelete ? (
          <View style={styles.heroActions}>
            {canEditStudent && !isAfterSchool ? (
              <View style={styles.heroActionCell}>
                <DetailActionButton
                  title={record.isMigrated ? "Unmark Migrated" : "Mark Migrated"}
                  icon={record.isMigrated ? "undo" : "moving"}
                  onPress={() => setConfirmTarget({ kind: "migrate" })}
                  variant="surface"
                />
              </View>
            ) : null}
            {canEditStudent ? (
              <View style={styles.heroActionCell}>
                <DetailActionButton
                  title="Edit Student Info"
                  icon="edit"
                  onPress={() => setModal("edit")}
                  variant="surface"
                />
              </View>
            ) : null}
            {canEditStudent ? (
              <View style={styles.heroActionCell}>
                <DetailActionButton
                  title={isAfterSchool ? "Manage Centre" : "Manage School"}
                  icon="school"
                  onPress={() => void handleOpenAssign()}
                  variant="surface"
                />
              </View>
            ) : null}
            {canDelete ? (
              <View style={styles.heroActionCell}>
                <DetailActionButton
                  title="Delete Student"
                  icon="delete"
                  onPress={() => setConfirmTarget({ kind: "deleteStudent" })}
                  variant="danger"
                />
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.heroSummary}>
          <DetailFieldGrid fields={heroFields} />
        </View>
      </View>

      {/* Demographics */}
      <DetailCard title="Demographics & Enrolment Records" icon="badge">
        <DetailFieldGrid fields={demographicsFields} capitalizeValues />
      </DetailCard>

      {/* Attendance Ledger */}
      <DetailCard title="Attendance Ledger" icon="calendar-month">
        <View style={styles.monthNavigator}>
          <TouchableOpacity
            onPress={() => selectAttendanceLog(0)}
            disabled={sortedAttendanceLogs.length === 0 || safeAttendanceIndex === 0}
            style={[
              styles.monthNavButton,
              (sortedAttendanceLogs.length === 0 || safeAttendanceIndex === 0) && {
                opacity: 0.3,
              },
            ]}
          >
            <Text style={styles.monthNavText}>«</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => selectAttendanceLog(safeAttendanceIndex - 1)}
            disabled={sortedAttendanceLogs.length === 0 || safeAttendanceIndex === 0}
            style={[
              styles.monthNavButton,
              (sortedAttendanceLogs.length === 0 || safeAttendanceIndex === 0) && {
                opacity: 0.3,
              },
            ]}
          >
            <Text style={styles.monthNavText}>‹</Text>
          </TouchableOpacity>
          <Text style={styles.monthLabel} numberOfLines={1}>
            {selectedAttendanceLog ? selectedAttendanceLog.month || "—" : "No months"}
          </Text>
          <TouchableOpacity
            onPress={() => selectAttendanceLog(safeAttendanceIndex + 1)}
            disabled={
              sortedAttendanceLogs.length === 0 ||
              safeAttendanceIndex >= sortedAttendanceLogs.length - 1
            }
            style={[
              styles.monthNavButton,
              (sortedAttendanceLogs.length === 0 ||
                safeAttendanceIndex >= sortedAttendanceLogs.length - 1) && {
                opacity: 0.3,
              },
            ]}
          >
            <Text style={styles.monthNavText}>›</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => selectAttendanceLog(sortedAttendanceLogs.length - 1)}
            disabled={
              sortedAttendanceLogs.length === 0 ||
              safeAttendanceIndex >= sortedAttendanceLogs.length - 1
            }
            style={[
              styles.monthNavButton,
              (sortedAttendanceLogs.length === 0 ||
                safeAttendanceIndex >= sortedAttendanceLogs.length - 1) && {
                opacity: 0.3,
              },
            ]}
          >
            <Text style={styles.monthNavText}>»</Text>
          </TouchableOpacity>
        </View>

        {!selectedAttendanceLog ? (
          <Text style={detailStyles.emptyText}>No attendance records found.</Text>
        ) : (
          <View style={{ paddingVertical: 8, gap: 6 }}>
            <View style={detailStyles.rowBetween}>
              <Text style={styles.attendanceMonth}>
                {selectedAttendanceLog.month || "—"}
              </Text>
              <Text style={styles.attendancePercent}>
                {Number(selectedAttendanceLog.percentage) || 0}% (
                {Number(selectedAttendanceLog.present) || 0}/
                {Number(selectedAttendanceLog.total) || 0})
              </Text>
            </View>
            <View style={styles.attendanceTrack}>
              <View
                style={[
                  styles.attendanceFill,
                  {
                    width: `${Math.min(
                      100,
                      Math.max(0, Number(selectedAttendanceLog.percentage) || 0),
                    )}%`,
                  },
                ]}
              />
            </View>
          </View>
        )}
      </DetailCard>

      {/* Dropout Risk */}
      <DetailCard
        title="Dropout Risk"
        icon="warning"
        style={{ borderColor: riskBorderColor }}
      >
        <View style={{ gap: 12 }}>
          <View style={detailStyles.rowBetween}>
            <Text style={styles.riskLabel}>Risk Level</Text>
            <Pill label={risk} backgroundColor={riskBg} color={riskColor} />
          </View>
          <View style={[styles.attendanceTrack, { height: 10 }]}>
            <View
              style={[
                styles.attendanceFill,
                {
                  backgroundColor: riskBarColor,
                  width: `${Math.min(100, Math.max(att, 5))}%`,
                },
              ]}
            />
          </View>
          <Text style={styles.riskAttendance}>Attendance: {att}%</Text>
          {riskReasons.map((reason) => (
            <Text key={reason} style={styles.riskReason}>
              • {reason}
            </Text>
          ))}
        </View>
      </DetailCard>

      {/* Program Linkages */}
      <DetailCard title="Program Linkages" icon="hub">
        <View style={{ gap: 12 }}>
          <View style={styles.linkageCard}>
            <Text style={styles.linkageLabel}>
              {isAfterSchool ? "After-School Centre" : "Partner School"}
            </Text>
            {unit ? (
              <TouchableOpacity
                onPress={() =>
                  router.push(`${unitDetailPrefix}/${unit.id}` as never)
                }
                activeOpacity={0.7}
              >
                <Text style={styles.linkageLink}>{unit.name}</Text>
              </TouchableOpacity>
            ) : (
              <Text style={styles.linkageUnassigned}>Unassigned</Text>
            )}
            <Text style={styles.linkageSub}>
              {unit
                ? unit.location || ""
                : isAfterSchool
                  ? "Not yet linked to any centre."
                  : "Not yet linked to any institution."}
            </Text>
          </View>

          <View style={styles.linkageCard}>
            <Text style={[styles.linkageLabel, { marginBottom: 8 }]}>
              {isAfterSchool ? "Fellows (via Centre)" : "Fellows (via School)"}
            </Text>
            {linkageFellows.length > 0 ? (
              <View style={{ gap: 8 }}>
                {linkageFellows.map((entry, index) => {
                  const fellow = entry.fellow;
                  const fellowId = fellow?.id || entry.id;
                  const fellowName = fellow?.name || "—";
                  return (
                    <View key={fellowId || index} style={styles.fellowRow}>
                      <View style={styles.fellowAvatar}>
                        <Text style={styles.fellowAvatarText}>
                          {fellowName
                            ? fellowName[0].toUpperCase()
                            : "?"}
                        </Text>
                      </View>
                      {fellowId ? (
                        <TouchableOpacity
                          onPress={() =>
                            router.push(`/fellow/${fellowId}` as never)
                          }
                          activeOpacity={0.7}
                        >
                          <Text style={styles.linkageLink}>{fellowName}</Text>
                        </TouchableOpacity>
                      ) : (
                        <Text style={styles.linkageLink}>{fellowName}</Text>
                      )}
                    </View>
                  );
                })}
              </View>
            ) : (
              <Text style={styles.linkageSub}>
                {unit
                  ? isAfterSchool
                    ? "No fellows assigned to this centre."
                    : "No fellows assigned to this school."
                  : isAfterSchool
                    ? "Assign a centre first."
                    : "Assign a school first."}
              </Text>
            )}
          </View>

          {!isAfterSchool ? (
            <View style={styles.linkageCard}>
              <Text style={[styles.linkageLabel, { marginBottom: 8 }]}>Family</Text>
              {record.beneficiary ? (
                <View style={detailStyles.rowBetween}>
                  <TouchableOpacity
                    onPress={() =>
                      router.push(`/participant/${record.beneficiary?.id}` as never)
                    }
                    activeOpacity={0.7}
                    style={{ flex: 1 }}
                  >
                    <Text style={styles.linkageLink}>
                      {record.beneficiary.name}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => void handleUnlinkBeneficiary()}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.unlinkText}>Unlink</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  onPress={() => setModal("linkBeneficiary")}
                  activeOpacity={0.7}
                >
                  <Text style={styles.linkParentsText}>+ Link Parents</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : null}
        </View>
      </DetailCard>

      {/* Academic Assessments */}
      <DetailCard
        title="Academic Assessments"
        icon="analytics"
        right={
          !isAfterSchool && canEditStudent && !isFellow ? (
            <TouchableOpacity
              onPress={() => setModal("assessment_templates")}
              style={styles.manageTemplatesButton}
              activeOpacity={0.75}
            >
              <MaterialIcons name="tune" size={15} color={EDU.onSurface} />
              <Text style={styles.manageTemplatesText}>Manage Templates</Text>
            </TouchableOpacity>
          ) : undefined
        }
      >
        {/* Current learning levels */}
        <View style={styles.levelsPanel}>
          <View style={styles.levelsHeader}>
            <Text style={styles.levelsCaption}>CURRENT LEARNING LEVELS</Text>
            <Text style={styles.levelsSession}>
              Session {activeAssessmentSession}
            </Text>
          </View>
          <View style={{ gap: 8 }}>
            {tileRows.map((row, rowIndex) => (
              <View key={rowIndex} style={{ flexDirection: "row", gap: 8 }}>
                {row.map((tile) => (
                  <View
                    key={tile.key}
                    style={[
                      styles.levelTile,
                      row.length === 1 ? { flexBasis: "100%" } : null,
                    ]}
                  >
                    <Text style={styles.levelTileTitle} numberOfLines={1}>
                      {tile.title}
                    </Text>
                    <Text
                      style={[
                        styles.levelTileValue,
                        !tile.assessed && { color: EDU.onSurfaceVariant },
                      ]}
                    >
                      {tile.value}
                    </Text>
                    {tile.meta ? (
                      <Text style={styles.levelTileMeta}>{tile.meta}</Text>
                    ) : null}
                  </View>
                ))}
              </View>
            ))}
          </View>
        </View>

        {/* Filters */}
        <View style={styles.assessmentFilters}>
          <View style={styles.filterHalf}>
            <Text style={styles.filterLabel}>Assessment Type</Text>
            <EducationSelect
              value={assessmentTypeFilter}
              options={[
                { value: "", label: "All Types" },
                { value: "BASELINE", label: "Baseline" },
                { value: "MIDLINE", label: "Midline" },
                { value: "ENDLINE", label: "Endline" },
              ]}
              onChange={(value) => {
                setAssessmentTypeFilter(value);
                resetAssessmentPage();
              }}
              title="Assessment Type"
              variant="outlined"
            />
          </View>
          <View style={styles.filterHalf}>
            <Text style={styles.filterLabel}>Academic Session</Text>
            <EducationSelect
              value={assessmentSessionFilter}
              options={[
                { value: "", label: "All Sessions" },
                ...assessmentSessions.map((session) => ({
                  value: session,
                  label: session,
                })),
              ]}
              onChange={(value) => {
                setAssessmentSessionFilter(value);
                resetAssessmentPage();
              }}
              title="Academic Session"
              variant="outlined"
            />
          </View>
          <View style={{ width: "100%" }}>
            <DateRangeFilter
              from={assessmentDateFrom}
              to={assessmentDateTo}
              onFromChange={(value) => {
                setAssessmentDateFrom(value);
                resetAssessmentPage();
              }}
              onToChange={(value) => {
                setAssessmentDateTo(value);
                resetAssessmentPage();
              }}
            />
          </View>
          {canEditStudent ? (
            <TouchableOpacity
              onPress={() => void handleNewAssessment()}
              style={styles.newAssessmentButton}
              activeOpacity={0.75}
            >
              <MaterialIcons name="add" size={16} color={EDU.primary} />
              <Text style={styles.newAssessmentText}>New Assessment</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Assessment forms */}
        {filteredAssessmentForms.length === 0 ? (
          <Text style={detailStyles.emptyText}>No assessment forms recorded yet.</Text>
        ) : (
          <View style={{ gap: 12 }}>
            {pagedAssessmentForms.map((form) => {
              const typeStyle =
                form.assessmentType === "BASELINE"
                  ? { backgroundColor: "#dbeafe", color: "#1d4ed8" }
                  : form.assessmentType === "MIDLINE"
                    ? { backgroundColor: "#fef3c7", color: "#a16207" }
                    : form.assessmentType === "ENDLINE"
                      ? { backgroundColor: "#dcfce7", color: "#15803d" }
                      : {
                          backgroundColor: EDU.surfaceVariant,
                          color: EDU.onSurfaceVariant,
                        };
              const formLevels = summarizeFormLevels(form, templates.flnCategories);
              return (
                <View key={form.id} style={styles.assessmentFormCard}>
                  <View style={styles.assessmentFormHeader}>
                    <View style={styles.assessmentChips}>
                      {form.assessmentType ? (
                        <View
                          style={[
                            styles.assessmentTypePill,
                            { backgroundColor: typeStyle.backgroundColor },
                          ]}
                        >
                          <Text
                            style={[
                              styles.assessmentTypeText,
                              { color: typeStyle.color },
                            ]}
                          >
                            {form.assessmentType}
                          </Text>
                        </View>
                      ) : null}
                      <Text style={styles.assessmentMetaText}>
                        {formatDate(form.date)}
                      </Text>
                      {form.fellow ? (
                        <Text style={styles.assessmentMetaText}>
                          by {form.fellow.name}
                        </Text>
                      ) : null}
                      {formLevels.subjects.map((subject: any) => (
                        <View key={subject.id} style={styles.subjectChip}>
                          <Text style={styles.subjectChipName}>{subject.name}</Text>
                          <Text style={styles.subjectChipValue}>
                            {displayLevel(subject.option)}
                          </Text>
                        </View>
                      ))}
                      {formLevels.rfLevel ? (
                        <View style={styles.rfChip}>
                          <Text style={styles.rfChipText}>
                            Reading Fluency {formLevels.rfLevel}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <View style={styles.assessmentFormActions}>
                      {canEditStudent ? (
                        <TouchableOpacity
                          onPress={() => void handleEditAssessment(form)}
                          style={styles.formIconButton}
                        >
                          <MaterialIcons
                            name="edit"
                            size={15}
                            color={EDU.onSurfaceVariant}
                          />
                        </TouchableOpacity>
                      ) : null}
                      {canDelete ? (
                        <TouchableOpacity
                          onPress={() =>
                            setConfirmTarget({
                              kind: "deleteAssessment",
                              id: form.id,
                            })
                          }
                          style={styles.formIconButton}
                        >
                          <MaterialIcons name="delete" size={15} color={EDU.error} />
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  </View>

                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    <View
                      style={[
                        styles.miniCard,
                        { flexBasis: isAfterSchool ? "47%" : "30%" },
                      ]}
                    >
                      <Text style={styles.miniCardLabel}>Enrolled</Text>
                      <Text style={styles.miniCardValue}>
                        {form.isEnrolledInSchool === null ||
                        form.isEnrolledInSchool === undefined
                          ? "—"
                          : form.isEnrolledInSchool
                            ? "Yes"
                            : "No"}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.miniCard,
                        { flexBasis: isAfterSchool ? "47%" : "30%" },
                      ]}
                    >
                      <Text style={styles.miniCardLabel}>RF Score</Text>
                      <Text style={styles.miniCardValue}>
                        {formLevels.rfScore !== null
                          ? `${formLevels.rfScore}/${formLevels.rfMax}`
                          : "—"}
                      </Text>
                      {formLevels.rfLevel ? (
                        <Text style={styles.miniCardExtra}>{formLevels.rfLevel}</Text>
                      ) : null}
                    </View>
                    {!isAfterSchool ? (
                      <View style={[styles.miniCard, { flexBasis: "30%" }]}>
                        <Text style={styles.miniCardLabel}>SEL</Text>
                        <Text style={styles.miniCardValue}>
                          {form.selResponses?.length || 0}/
                          {templates.selQuestions.length || 0}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {filteredAssessmentForms.length > 0 ? (
          <CompactPager
            currentPage={safeAssessmentPage}
            totalItems={filteredAssessmentForms.length}
            itemsPerPage={ASSESSMENT_PAGE_SIZE}
            onPageChange={setAssessmentPage}
          />
        ) : null}
      </DetailCard>

      {/* Learning Assessment History */}
      <DetailCard title="Learning Assessment History" icon="menu-book">
        <View style={{ marginBottom: 12 }}>
          <DateRangeFilter
            from={learningDateFrom}
            to={learningDateTo}
            onFromChange={setLearningDateFrom}
            onToChange={setLearningDateTo}
          />
        </View>
        {filteredLearningAssessments.length === 0 ? (
          <Text style={detailStyles.emptyText}>
            No learning assessments recorded yet.
          </Text>
        ) : (
          <View>
            {filteredLearningAssessments.map((entry, index) => (
              <View
                key={entry.id}
                style={[
                  styles.historyRow,
                  index === filteredLearningAssessments.length - 1 && {
                    borderBottomWidth: 0,
                  },
                ]}
              >
                <Text style={styles.historyDate}>{formatDate(entry.date)}</Text>
                <Pill
                  label={entry.canRead ? "Can Read" : "Cannot Read"}
                  backgroundColor={
                    entry.canRead ? "rgba(0,104,87,0.1)" : "rgba(186,26,26,0.1)"
                  }
                  color={entry.canRead ? EDU.primary : EDU.error}
                />
              </View>
            ))}
          </View>
        )}
      </DetailCard>

      {/* Homework History */}
      <DetailCard title="Homework History" icon="assignment">
        <View style={{ marginBottom: 12 }}>
          <DateRangeFilter
            from={homeworkDateFrom}
            to={homeworkDateTo}
            onFromChange={setHomeworkDateFrom}
            onToChange={setHomeworkDateTo}
          />
        </View>
        {filteredHomeworkRecords.length === 0 ? (
          <Text style={detailStyles.emptyText}>No homework records yet.</Text>
        ) : (
          <View>
            {filteredHomeworkRecords.map((entry, index) => {
              const statusStyle =
                HOMEWORK_STATUS_STYLES[entry.homeworkStatus || ""] || {
                  label: entry.homeworkStatus || "—",
                  backgroundColor: EDU.surfaceContainer,
                  color: EDU.onSurfaceVariant,
                };
              return (
                <View
                  key={entry.id}
                  style={[
                    styles.historyRow,
                    index === filteredHomeworkRecords.length - 1 && {
                      borderBottomWidth: 0,
                    },
                  ]}
                >
                  <Text style={styles.historyDate}>{formatDate(entry.date)}</Text>
                  <Pill
                    label={statusStyle.label}
                    backgroundColor={statusStyle.backgroundColor}
                    color={statusStyle.color}
                  />
                </View>
              );
            })}
          </View>
        )}
      </DetailCard>

      {/* Transition History */}
      <DetailCard
        title={isAfterSchool ? "Transition History" : "School Transition History"}
        icon="trending-up"
        right={
          canEditStudent ? (
            <TouchableOpacity
              onPress={() => {
                setEditingTransition(null);
                setModal("transition");
              }}
              style={styles.addTransitionButton}
              activeOpacity={0.75}
            >
              <MaterialIcons name="add" size={14} color={EDU.primary} />
              <Text style={styles.addTransitionText}>Add</Text>
            </TouchableOpacity>
          ) : undefined
        }
      >
        {transitions.length === 0 ? (
          <Text style={detailStyles.emptyText}>No transition records yet.</Text>
        ) : (
          <View>
            {transitions.map((transition, index) => {
              const statusStyle =
                TRANSITION_STATUS_STYLES[transition.status || ""] ||
                TRANSITION_STATUS_STYLES.OTHER;
              const detailLine = [transition.description, transition.location]
                .filter(Boolean)
                .join(" — ");
              return (
                <View
                  key={transition.id}
                  style={[
                    styles.transitionRow,
                    index === transitions.length - 1 && { borderBottomWidth: 0 },
                  ]}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.transitionMetaRow}>
                      <Pill
                        label={statusStyle.label}
                        backgroundColor={statusStyle.backgroundColor}
                        color={statusStyle.color}
                      />
                      <Text style={styles.transitionDate}>
                        {transition.month} {transition.academicYear}
                      </Text>
                    </View>
                    {detailLine ? (
                      <Text style={styles.transitionSub} numberOfLines={1}>
                        {detailLine}
                      </Text>
                    ) : null}
                  </View>
                  {canEditStudent ? (
                    <View style={styles.transitionActions}>
                      <TouchableOpacity
                        onPress={() => {
                          setEditingTransition(transition);
                          setModal("transition");
                        }}
                        style={styles.formIconButton}
                      >
                        <MaterialIcons
                          name="edit"
                          size={15}
                          color={EDU.onSurfaceVariant}
                        />
                      </TouchableOpacity>
                      {canDelete ? (
                        <TouchableOpacity
                          onPress={() =>
                            setConfirmTarget({
                              kind: "deleteTransition",
                              id: transition.id,
                            })
                          }
                          style={styles.formIconButton}
                        >
                          <MaterialIcons name="delete" size={15} color={EDU.error} />
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
      </DetailCard>

      {/* Modals */}
      <EditStudentModal
        visible={modal === "edit"}
        kind={kind}
        student={record}
        endpoint={studentEndpoint}
        photoEndpoint={photoEndpoint}
        onClose={() => setModal(null)}
        onSaved={async () => {
          await loadStudent(true);
        }}
        onNotify={notify}
      />

      <AssignUnitModal
        visible={modal === "unit"}
        kind={kind}
        currentUnitId={unit?.id}
        currentUnitName={unit?.name}
        units={availableUnits}
        onClose={() => setModal(null)}
        onAssign={handleAssignUnit}
      />

      <AssessmentFormModal
        visible={modal === "assessment_form"}
        kind={kind}
        student={record}
        user={user}
        templates={templates}
        editingForm={editingForm}
        onClose={() => {
          setModal(null);
          setEditingForm(null);
        }}
        onSave={handleSaveAssessment}
        onNotify={notify}
      />

      {!isAfterSchool ? (
        <AssessmentTemplatesModal
          visible={modal === "assessment_templates"}
          onClose={() => setModal(null)}
          onChanged={loadTemplates}
          onNotify={notify}
        />
      ) : null}

      <TransitionModal
        visible={modal === "transition"}
        kind={kind}
        editing={editingTransition}
        onClose={() => {
          setModal(null);
          setEditingTransition(null);
        }}
        onSave={handleSaveTransition}
        onNotify={notify}
      />

      {!isAfterSchool ? (
        <LinkParentsModal
          visible={modal === "linkBeneficiary"}
          studentEndpoint={studentEndpoint}
          onClose={() => setModal(null)}
          onLinked={async () => {
            await loadStudent(true);
          }}
          onNotify={notify}
        />
      ) : null}

      <ConfirmDialog
        visible={Boolean(confirmTarget)}
        title={confirmConfig.title}
        message={confirmConfig.message}
        confirmText={confirmConfig.confirmText}
        variant={confirmTarget?.kind === "migrate" ? "primary" : "danger"}
        onClose={() => setConfirmTarget(null)}
        onConfirm={() => void handleConfirmAction()}
      />

      <PhotoLightbox
        visible={Boolean(lightboxPhoto)}
        src={lightboxPhoto}
        alt="Student photo"
        onClose={() => setLightboxPhoto(null)}
      />
    </StackScreen>
  );
}

function CompactPager({
  currentPage,
  totalItems,
  itemsPerPage,
  onPageChange,
}: {
  currentPage: number;
  totalItems: number;
  itemsPerPage: number;
  onPageChange: (page: number) => void;
}) {
  const [jumpTo, setJumpTo] = useState("");
  const safeTotal = Math.max(0, Number(totalItems) || 0);
  const totalPages = Math.max(1, Math.ceil(safeTotal / itemsPerPage));
  const safePage = Math.min(Math.max(1, Number(currentPage) || 1), totalPages);
  const startEntry = safeTotal === 0 ? 0 : (safePage - 1) * itemsPerPage + 1;
  const endEntry = Math.min(safePage * itemsPerPage, safeTotal);
  const hasPagination = totalPages > 1;

  useEffect(() => {
    if (currentPage > totalPages) onPageChange(totalPages);
  }, [currentPage, totalPages, onPageChange]);

  const goToPage = () => {
    const page = Number(jumpTo);
    if (Number.isFinite(page) && page >= 1 && page <= totalPages) {
      onPageChange(Math.floor(page));
    }
    setJumpTo("");
  };

  return (
    <View style={styles.compactPager}>
      <Text style={styles.compactPagerRange}>
        Showing {startEntry} to {endEntry} of {safeTotal} entries
      </Text>
      {hasPagination ? (
        <View style={styles.compactPagerControls}>
          <TouchableOpacity
            disabled={safePage === 1}
            onPress={() => onPageChange(Math.max(1, safePage - 1))}
            style={[styles.compactPagerButton, safePage === 1 && { opacity: 0.5 }]}
          >
            <Text style={styles.compactPagerButtonText}>Prev</Text>
          </TouchableOpacity>
          <Text style={styles.compactPagerIndicator}>
            Page {safePage} of {totalPages}
          </Text>
          <TouchableOpacity
            disabled={safePage === totalPages}
            onPress={() => onPageChange(Math.min(totalPages, safePage + 1))}
            style={[
              styles.compactPagerButton,
              safePage === totalPages && { opacity: 0.5 },
            ]}
          >
            <Text style={styles.compactPagerButtonText}>Next</Text>
          </TouchableOpacity>
          <View style={styles.compactPagerJump}>
            <TextInput
              value={jumpTo}
              onChangeText={setJumpTo}
              onSubmitEditing={goToPage}
              onBlur={() => {
                if (jumpTo.trim() !== "") goToPage();
              }}
              keyboardType="number-pad"
              returnKeyType="go"
              placeholder="Page"
              placeholderTextColor="rgba(61,73,69,0.6)"
              style={styles.compactPagerInput}
            />
            <TouchableOpacity onPress={goToPage} style={styles.compactPagerGo}>
              <Text style={styles.compactPagerGoText}>Go</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  backLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
    marginBottom: 16,
  },
  backLinkText: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: "700",
    letterSpacing: 1.1,
    textTransform: "uppercase",
    color: EDU.slate500,
  },

  // Hero
  heroCard: {
    backgroundColor: EDU.surfaceContainerLowest,
    borderRadius: 24,
    padding: 20,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: EDU.surfaceContainerLow,
    overflow: "hidden",
    ...EDU_SHADOW,
  },
  heroAccent: {
    position: "absolute",
    top: -48,
    right: -48,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: "rgba(0,104,87,0.05)",
  },
  heroIdentityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },
  avatarFrame: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 4,
    borderColor: EDU.surface,
    backgroundColor: EDU.primaryContainer,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    shadowColor: "#191c1d",
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  cameraBadge: {
    position: "absolute",
    bottom: 2,
    right: 2,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: EDU.primary,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000000",
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  heroNameRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  heroName: {
    fontSize: 24,
    lineHeight: 29,
    fontWeight: "700",
    letterSpacing: -0.24,
    textTransform: "capitalize",
    color: EDU.onSurface,
    flexShrink: 1,
  },
  heroUnitRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  heroUnitText: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "500",
    color: EDU.onSurfaceVariant,
    flexShrink: 1,
  },
  heroActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 16,
    marginHorizontal: -4,
  },
  heroActionCell: {
    flexGrow: 1,
    flexBasis: "46%",
    minWidth: 140,
    paddingHorizontal: 4,
  },
  heroSummary: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: EDU.surfaceContainer,
  },

  // Attendance / risk
  monthNavigator: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    backgroundColor: "rgba(243,244,245,0.3)",
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginBottom: 16,
  },
  monthNavButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  monthNavText: { fontSize: 14, fontWeight: "700", color: EDU.onSurfaceVariant },
  monthLabel: {
    flex: 1,
    textAlign: "center",
    fontSize: 12,
    fontWeight: "700",
    color: EDU.onSurface,
  },
  attendanceMonth: { fontSize: 14, fontWeight: "600", color: EDU.onSurface },
  attendancePercent: { fontSize: 14, fontWeight: "600", color: EDU.primary },
  attendanceTrack: {
    width: "100%",
    height: 8,
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainerLow,
    overflow: "hidden",
  },
  attendanceFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: EDU.primary,
  },
  riskLabel: { fontSize: 14, color: EDU.onSurfaceVariant },
  riskAttendance: { fontSize: 12, color: EDU.onSurfaceVariant },
  riskReason: { fontSize: 12, lineHeight: 17, color: EDU.onSurfaceVariant },

  // Program linkages
  linkageCard: {
    backgroundColor: EDU.surface,
    borderRadius: 16,
    padding: 16,
  },
  linkageLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
    marginBottom: 4,
  },
  linkageLink: { fontSize: 14, fontWeight: "600", color: EDU.primary },
  linkageUnassigned: {
    fontSize: 14,
    fontWeight: "600",
    color: EDU.onSurfaceVariant,
  },
  linkageSub: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 17,
    color: EDU.onSurfaceVariant,
  },
  fellowRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  fellowAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: EDU.primaryContainer,
    alignItems: "center",
    justifyContent: "center",
  },
  fellowAvatarText: {
    fontSize: 12,
    fontWeight: "700",
    color: EDU.onPrimaryContainer,
  },
  unlinkText: { fontSize: 12, fontWeight: "500", color: EDU.error },
  linkParentsText: { fontSize: 12, fontWeight: "500", color: EDU.primary },

  // Academic assessments
  manageTemplatesButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainer,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
  },
  manageTemplatesText: { fontSize: 14, fontWeight: "600", color: EDU.onSurface },
  levelsPanel: {
    marginBottom: 24,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    backgroundColor: "rgba(243,244,245,0.4)",
    padding: 16,
  },
  levelsHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 12,
  },
  levelsCaption: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.1,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  levelsSession: { fontSize: 10, color: EDU.onSurfaceVariant },
  levelTile: {
    flex: 1,
    minWidth: 0,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.1)",
    backgroundColor: EDU.surface,
    padding: 12,
  },
  levelTileTitle: {
    fontSize: 10,
    textTransform: "uppercase",
    letterSpacing: 0.4,
    color: EDU.onSurfaceVariant,
  },
  levelTileValue: {
    marginTop: 4,
    fontSize: 14,
    fontWeight: "600",
    color: EDU.onSurface,
  },
  levelTileMeta: { marginTop: 2, fontSize: 10, color: EDU.onSurfaceVariant },
  assessmentFilters: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-end",
    gap: 12,
    marginBottom: 24,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(188,202,196,0.2)",
  },
  filterHalf: { width: "47%", minWidth: 140 },
  filterLabel: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "600",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
    marginBottom: 4,
  },
  newAssessmentButton: {
    marginLeft: "auto",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    backgroundColor: "rgba(0,104,87,0.1)",
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  newAssessmentText: { fontSize: 14, fontWeight: "600", color: EDU.primary },
  assessmentFormCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.1)",
    backgroundColor: EDU.surfaceContainerLow,
    padding: 16,
  },
  assessmentFormHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 12,
  },
  assessmentChips: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  assessmentTypePill: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  assessmentTypeText: { fontSize: 12, fontWeight: "700" },
  assessmentMetaText: { fontSize: 12, color: EDU.onSurfaceVariant },
  subjectChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainer,
    paddingHorizontal: 8,
    paddingVertical: 2,
    maxWidth: "100%",
  },
  subjectChipName: {
    fontSize: 10,
    fontWeight: "600",
    color: EDU.onSurface,
    flexShrink: 1,
  },
  subjectChipValue: { fontSize: 10, color: EDU.onSurfaceVariant, flexShrink: 1 },
  rfChip: {
    borderRadius: 999,
    backgroundColor: "rgba(0,104,87,0.1)",
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  rfChipText: { fontSize: 10, fontWeight: "600", color: EDU.primary },
  assessmentFormActions: { flexDirection: "row", alignItems: "center", gap: 4 },
  formIconButton: {
    padding: 6,
    borderRadius: 999,
  },
  miniCard: {
    backgroundColor: EDU.surface,
    borderRadius: 4,
    padding: 8,
    alignItems: "center",
    minWidth: 0,
  },
  miniCardLabel: {
    fontSize: 10,
    lineHeight: 14,
    textTransform: "uppercase",
    letterSpacing: 0.3,
    color: EDU.onSurfaceVariant,
  },
  miniCardValue: {
    fontSize: 14,
    fontWeight: "600",
    color: EDU.onSurface,
    textAlign: "center",
  },
  miniCardExtra: {
    fontSize: 10,
    fontWeight: "600",
    color: EDU.primary,
    marginTop: 2,
  },

  // Compact pagination
  compactPager: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: EDU.surfaceContainerLow,
    gap: 8,
  },
  compactPagerRange: {
    textAlign: "center",
    fontSize: 12,
    color: EDU.onSurfaceVariant,
  },
  compactPagerControls: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  compactPagerButton: {
    height: 28,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    paddingHorizontal: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  compactPagerButtonText: { fontSize: 12, fontWeight: "600", color: EDU.onSurface },
  compactPagerIndicator: {
    fontSize: 12,
    fontWeight: "600",
    color: EDU.onSurfaceVariant,
    paddingHorizontal: 2,
  },
  compactPagerJump: { flexDirection: "row", alignItems: "center", gap: 6 },
  compactPagerInput: {
    width: 48,
    height: 32,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    borderRadius: 4,
    textAlign: "center",
    fontSize: 12,
    fontWeight: "600",
    color: EDU.onSurface,
    paddingHorizontal: 4,
    paddingVertical: 0,
  },
  compactPagerGo: {
    height: 32,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  compactPagerGoText: { fontSize: 12, fontWeight: "700", color: EDU.onSurface },

  // History and transitions
  historyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: EDU.surfaceContainer,
  },
  historyDate: { fontSize: 12, color: EDU.onSurfaceVariant },
  addTransitionButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    backgroundColor: "rgba(0,104,87,0.1)",
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  addTransitionText: { fontSize: 14, fontWeight: "600", color: EDU.primary },
  transitionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: EDU.surfaceContainer,
  },
  transitionMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  transitionDate: { fontSize: 12, color: EDU.onSurfaceVariant },
  transitionSub: { marginTop: 2, fontSize: 12, color: EDU.onSurfaceVariant },
  transitionActions: { flexDirection: "row", alignItems: "center", gap: 4 },

  // Toast
  toastWrap: {
    position: "absolute",
    left: 16,
    right: 16,
    top: 76,
    alignItems: "center",
    zIndex: 50,
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    maxWidth: 520,
    borderRadius: 12,
    backgroundColor: EDU.onSurface,
    paddingHorizontal: 16,
    paddingVertical: 12,
    ...EDU_SHADOW_LG,
    elevation: 14,
  },
  toastText: {
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
    color: "#ffffff",
  },
});
