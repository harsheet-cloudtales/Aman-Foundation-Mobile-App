import type { DirectoryUnit, StudentRow } from "@/lib/education/students";

export interface LinkageFellow {
  id?: string;
  fellow?: { id: string; name?: string | null; email?: string | null } | null;
}

export interface LinkageUnit {
  id: string;
  name?: string | null;
  location?: string | null;
  fellows?: LinkageFellow[];
}

export interface StudentBeneficiary {
  id: string;
  name?: string | null;
  enrolmentId?: string | null;
  village?: string | null;
  district?: string | null;
}

export interface AttendanceDayLog {
  id?: string;
  date?: string;
  status?: string;
  [key: string]: any;
}

export interface AttendanceLog {
  id: string;
  month?: string | null;
  percentage?: number | null;
  present?: number | null;
  total?: number | null;
  dayLogs?: AttendanceDayLog[];
  [key: string]: any;
}

export interface AssessmentSubjectResponse {
  subjectTemplateId: string;
  selectedOption?: string | null;
  subjectTemplate?: { id?: string; name?: string; order?: number } | null;
}

export interface FlnResponse {
  flnQuestionId?: string;
  score?: number | string | null;
  flnQuestion?: any;
  [key: string]: any;
}

export interface SelResponse {
  selQuestionId?: string;
  answer?: string | null;
  selQuestion?: any;
  [key: string]: any;
}

export interface AssessmentFormRecord {
  id: string;
  assessmentType?: string | null;
  date?: string | null;
  isEnrolledInSchool?: boolean | null;
  reasonNotEnrolled?: string | null;
  fellow?: { id?: string; name?: string | null } | null;
  school?: { id?: string; name?: string | null } | null;
  centre?: { id?: string; name?: string | null } | null;
  subjectResponses?: AssessmentSubjectResponse[];
  flnResponses?: FlnResponse[];
  selResponses?: SelResponse[];
  createdAt?: string;
  [key: string]: any;
}

export interface LearningAssessmentRecord {
  id: string;
  date?: string | null;
  canRead?: boolean | null;
  [key: string]: any;
}

export interface HomeworkRecord {
  id: string;
  date?: string | null;
  homeworkStatus?: string | null;
  [key: string]: any;
}

export interface TransitionRecord {
  id: string;
  academicYear?: string | null;
  month?: string | null;
  status?: string | null;
  description?: string | null;
  location?: string | null;
  [key: string]: any;
}

export interface StudentDetailRecord
  extends Omit<StudentRow, "school" | "centre" | "beneficiary"> {
  phone?: string | null;
  landmark?: string | null;
  aadharNumber?: string | null;
  state?: string | null;
  block?: string | null;
  village?: string | null;
  address?: string | null;
  schoolId?: string | null;
  centreId?: string | null;
  fellowId?: string | null;
  beneficiaryId?: string | null;
  school?: LinkageUnit | null;
  centre?: LinkageUnit | null;
  beneficiary?: StudentBeneficiary | null;
  attendanceLogs?: AttendanceLog[];
  assessmentForms?: AssessmentFormRecord[];
  learningAssessments?: LearningAssessmentRecord[];
  homeworkRecords?: HomeworkRecord[];
  transitions?: TransitionRecord[];
}

export interface AssessmentTemplateState {
  flnCategories: any[];
  selQuestions: any[];
  subjectTemplates: any[];
}

export interface CentreFellowOption {
  id: string;
  name: string;
}

export type DetailModalKind =
  | "edit"
  | "unit"
  | "assessment_form"
  | "assessment_templates"
  | "transition"
  | "linkBeneficiary"
  | "addBeneficiary"
  | null;

export type DetailUnitLookup = DirectoryUnit;
