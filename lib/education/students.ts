// Shared student-directory models and helpers derived from the web app's
// education/students and education/after-school-students pages.

import { formatDisplayDate } from "@/lib/time";
import { deriveAcademicStatus } from "./academicStatus";
import { displayLevel } from "./assessmentLevels";

export type StudentKind = "school" | "after-school";

export interface DirectoryUnit {
  id: string;
  name: string;
  location?: string | null;
}

export interface NamedRef {
  id: string;
  name: string;
}

export interface AssessmentPhaseSummary {
  date?: string | null;
  score?: number | null;
  maxScore?: number | null;
  scorePercent?: number | null;
  level?: string | null;
  levelKey?: string | null;
  levelOrder?: number | null;
  subjects?: {
    id: string;
    name: string;
    option: string;
    order?: number;
  }[];
}

export interface StudentAssessmentSummary {
  session?: string | null;
  source?: string | null;
  phases?: {
    BASELINE?: AssessmentPhaseSummary | null;
    MIDLINE?: AssessmentPhaseSummary | null;
    ENDLINE?: AssessmentPhaseSummary | null;
  } | null;
  currentLevel?: {
    phase?: string;
    level?: string | null;
    levelKey?: string | null;
    levelOrder?: number | null;
    scorePercent?: number | null;
    date?: string | null;
  } | null;
  currentSubjects?: {
    id: string;
    name: string;
    option: string;
    order?: number;
  }[];
}

export interface StudentRow {
  id: string;
  name: string;
  studentId?: string | null;
  grade?: string | null;
  gradeGroup?: string | null;
  gender?: string | null;
  attendance?: number | string | null;
  status?: string | null;
  dob?: string | null;
  district?: string | null;
  guardianName?: string | null;
  guardianRelation?: string | null;
  guardianPhone?: string | null;
  fatherName?: string | null;
  fatherMobile?: string | null;
  motherName?: string | null;
  motherMobile?: string | null;
  email?: string | null;
  address?: string | null;
  primaryLanguage?: string | null;
  enrolmentDate?: string | null;
  photoUrl?: string | null;
  isMigrated?: boolean | null;
  school?: { id: string; name?: string | null; location?: string | null } | null;
  centre?: { id: string; name?: string | null; location?: string | null } | null;
  fellow?: { id?: string; name?: string | null } | null;
  assessmentSummary?: StudentAssessmentSummary | null;
}

export interface StudentFormState {
  name: string;
  schoolId: string;
  centreId: string;
  fellowId: string;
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
  guardianName: string;
  guardianRelation: string;
  guardianPhone: string;
  fatherName: string;
  fatherMobile: string;
  motherName: string;
  motherMobile: string;
  enrolmentDate: string;
}

export const EMPTY_STUDENT_FORM: StudentFormState = {
  name: "",
  schoolId: "",
  centreId: "",
  fellowId: "",
  dob: "",
  gender: "",
  grade: "Grade 1",
  gradeGroup: "Primary",
  state: "",
  district: "",
  block: "",
  village: "",
  landmark: "",
  aadharNumber: "",
  primaryLanguage: "",
  email: "",
  guardianName: "",
  guardianRelation: "",
  guardianPhone: "",
  fatherName: "",
  fatherMobile: "",
  motherName: "",
  motherMobile: "",
  enrolmentDate: "",
};

export const SCHOOL_GRADE_OPTIONS = Array.from(
  { length: 10 },
  (_, index) => `Grade ${index + 1}`,
);

export const AFTER_SCHOOL_GRADE_OPTIONS = Array.from(
  { length: 12 },
  (_, index) => `Grade ${index + 1}`,
);

export const GRADE_FILTER_OPTIONS = [
  "All Grades",
  ...Array.from({ length: 10 }, (_, index) => `Grade ${index + 1}`),
];

export function gradeOptionsFor(kind: StudentKind): string[] {
  return kind === "after-school"
    ? AFTER_SCHOOL_GRADE_OPTIONS
    : SCHOOL_GRADE_OPTIONS;
}

export function gradeGroupOptionsFor(kind: StudentKind) {
  if (kind === "after-school") {
    return [
      { value: "", label: "Not applicable" },
      { value: "Primary", label: "Primary" },
      { value: "Middle", label: "Middle" },
      { value: "Secondary", label: "Secondary" },
      { value: "Senior Secondary", label: "Senior Secondary" },
    ];
  }
  return ["Primary", "Middle", "Secondary", "Senior Secondary"].map(
    (value) => ({ value, label: value }),
  );
}

/** Mirrors the web directory's initials helper (first letter of each word, max 2). */
export function getStudentInitials(name?: string | null): string {
  return (
    String(name || "")
      .split(" ")
      .map((part) => part[0])
      .join("")
      .toUpperCase()
      .substring(0, 2) || "ST"
  );
}

/** Avatar colour rotation from the web directory. */
export function getStudentAvatarColors(name?: string | null) {
  const classes = [
    { backgroundColor: "#00846e", color: "#f4fffa" }, // primary-container
    { backgroundColor: "#fc820c", color: "#5e2c00" }, // secondary-container
    { backgroundColor: "#6f7678", color: "#f9fdff" }, // tertiary-container
    { backgroundColor: "#e1e3e4", color: "#191c1d" }, // surface-variant
  ];
  return classes[(name || "").length % classes.length];
}

export function studentUnitOf(student: StudentRow, kind: StudentKind) {
  return kind === "after-school" ? student.centre : student.school;
}

export function studentUnitFilterValue(kind: StudentKind) {
  return kind === "after-school" ? "All Centres" : "All Schools";
}

export function studentFellowFilterValue() {
  return "All Fellows";
}

export function studentUnitLabel(kind: StudentKind) {
  return kind === "after-school" ? "Centre" : "School";
}

/** Builds the exact POST payload used by the web Add Student modal. */
export function buildStudentPayload(kind: StudentKind, form: StudentFormState) {
  const { schoolId, centreId, fellowId, ...fields } = form;
  return {
    ...fields,
    attendance: 0,
    dob: fields.dob || null,
    enrolmentDate: fields.enrolmentDate || null,
    ...(kind === "after-school"
      ? { centreId, fellowId: fellowId || null }
      : { schoolId }),
  };
}

/** Required-field checks matching the web form + API contract. */
export function validateStudentForm(kind: StudentKind, form: StudentFormState) {
  const checks: [unknown, string][] = [
    [form.name.trim(), "Full Name is required."],
    [
      kind === "after-school" ? form.centreId : form.schoolId,
      kind === "after-school" ? "Centre is required." : "Partner School Linkage is required.",
    ],
    [form.dob, "Date of Birth is required."],
    [form.gender, "Gender is required."],
    [form.grade, "Grade is required."],
    [form.gradeGroup, "Grade Group is required."],
    [form.state, "State is required."],
    [form.district, "District is required."],
    [form.block.trim(), "Block is required."],
    [form.village.trim(), "City / Village is required."],
    [form.primaryLanguage.trim(), "Primary Language is required."],
    [form.fatherName.trim(), "Father's Name is required."],
    [form.fatherMobile.trim(), "Father's Mobile is required."],
    [form.motherName.trim(), "Mother's Name is required."],
    [form.enrolmentDate, "Enrolment Date is required."],
  ];
  const failed = checks.find(([value]) => !value);
  return failed ? failed[1] : null;
}

function formatPhaseForExport(phase?: AssessmentPhaseSummary | null) {
  if (!phase) return "";
  const score =
    phase.scorePercent !== null && phase.scorePercent !== undefined
      ? `${phase.scorePercent}%`
      : "";
  return [phase.level, score].filter(Boolean).join(" ");
}

function exportDate(value?: string | null) {
  return value ? formatDisplayDate(value, "") : "";
}

/** Exact row shape used by the web directory's XLSX export. */
export function buildStudentExportRows(
  kind: StudentKind,
  students: StudentRow[],
): Record<string, string | number>[] {
  const isAfterSchool = kind === "after-school";

  const subjectNames = new Map<string, string>();
  for (const student of students) {
    for (const subject of student.assessmentSummary?.currentSubjects || []) {
      if (subject.name) subjectNames.set(subject.id, subject.name);
    }
  }
  const subjectColumns = Array.from(subjectNames.values());

  return students.map((student) => {
    const base: Record<string, string | number> = {
      "Student ID": student.studentId || "",
      Name: student.name,
      ...(isAfterSchool
        ? { Centre: student.centre?.name || "Unassigned" }
        : { School: student.school?.name || "Unassigned" }),
      Grade: student.grade || "",
      "Grade Group": student.gradeGroup || "",
      Gender: student.gender || "",
      "Date of Birth": exportDate(student.dob),
      District: student.district || "",
      "Primary Language": student.primaryLanguage || "",
      "Guardian Name": student.guardianName || "",
      "Guardian Relation": student.guardianRelation || "",
      "Guardian Phone": student.guardianPhone || "",
      "Father's Name": student.fatherName || "",
      "Father's Mobile": student.fatherMobile || "",
      "Mother's Name": student.motherName || "",
      "Mother's Mobile": student.motherMobile || "",
      Email: student.email || "",
      Address: student.address || "",
      "Enrolment Date": exportDate(student.enrolmentDate),
      "Attendance (%)":
        Number(student.attendance) > 0 ? student.attendance || "" : "No Data",
      "Academic Status": deriveAcademicStatus(
        Number(student.attendance) > 0 ? student.attendance : null,
      ),
      Fellow: isAfterSchool
        ? student.fellow?.name || ""
        : student.fellow?.name || "Unassigned",
      "Baseline (RF)": formatPhaseForExport(
        student.assessmentSummary?.phases?.BASELINE,
      ),
      "Midline (RF)": formatPhaseForExport(
        student.assessmentSummary?.phases?.MIDLINE,
      ),
      "Endline (RF)": formatPhaseForExport(
        student.assessmentSummary?.phases?.ENDLINE,
      ),
      "Current RF Level": student.assessmentSummary?.currentLevel?.level || "",
      ...(isAfterSchool ? {} : { Migrated: student.isMigrated ? "Yes" : "No" }),
    };

    for (const name of subjectColumns) {
      base[`${name} Level`] = "";
    }
    for (const subject of student.assessmentSummary?.currentSubjects || []) {
      if (subject.name) {
        base[`${subject.name} Level`] = displayLevel(subject.option);
      }
    }
    return base;
  });
}

/** Exact export columns for the web Learning Levels panel. */
export function buildLearningLevelExportRows({
  cards,
  phaseLabel,
  session,
}: {
  cards: {
    title: string;
    levels: { key: string; label: string }[];
    counts: Record<string, number>;
    assessed: number;
  }[];
  phaseLabel: string;
  session?: string | null;
}) {
  const rows: Record<string, string | number>[] = [];
  for (const card of cards) {
    if (!card.levels.length) continue;
    for (const level of card.levels) {
      rows.push({
        Subject: card.title,
        Level: level.label,
        Students: card.counts[level.key] || 0,
        "Assessed Students": card.assessed,
        Phase: phaseLabel,
        Session: session || "",
      });
    }
  }
  return rows;
}
