import { toIsoDateOnly } from "./format";
import { getDefaultDepartment } from "./organization";
import { composeProfileAddress } from "./profileCompleteness";
import { isProgramStaffRole, normalizeRoleCode } from "./roles";
import type {
  EmployeeDetail,
  EmployeeReference,
  EmployeeUpdatePayload,
} from "./services/employees";
import {
  firstError,
  toAadhaarInput,
  toBankAccountInput,
  toIfscInput,
  toMobileInput,
  toPanInput,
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
} from "./validation";

/** Roles allowed to record employee exit details. */
export const EXIT_MANAGER_ROLES = ["ADMIN", "HR"];

export interface EmployeeFormState {
  name: string;
  email: string;
  mobile: string;
  department: string;
  gender: string;
  maritalStatus: string;
  bloodGroup: string;
  address: string;
  state: string;
  district: string;
  block: string;
  village: string;
  landmark: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  aadharNumber: string;
  panCard: string;
  voterId: string;
  highestQualification: string;
  highestQualificationDetail: string;
  bankName: string;
  bankAccountNo: string;
  bankIfsc: string;
  dob: string;
  dateOfJoining: string;
  dateOfLeaving: string;
  resignationReason: string;
  managerId: string;
}

function str(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

/** Mirrors buildForm() in aman_foundation/src/app/hr/[id]/page.js. */
export function buildEmployeeForm(employee: EmployeeDetail): EmployeeFormState {
  return {
    name: str(employee.name),
    email: str(employee.email),
    mobile: toMobileInput(employee.mobile ?? ""),
    department:
      str(employee.department) || getDefaultDepartment(employee.role?.name || undefined) || "",
    gender: str(employee.gender),
    maritalStatus: str(employee.maritalStatus),
    bloodGroup: str(employee.bloodGroup),
    address: str(employee.address),
    state: str(employee.state),
    district: str(employee.district),
    block: str(employee.block),
    village: str(employee.village),
    landmark: str(employee.landmark),
    emergencyContactName: str(employee.emergencyContactName),
    emergencyContactPhone: toMobileInput(employee.emergencyContactPhone ?? ""),
    aadharNumber: toAadhaarInput(employee.aadharNumber ?? ""),
    panCard: toPanInput(employee.panCard ?? ""),
    voterId: toVoterIdInput(employee.voterId ?? ""),
    highestQualification: str(employee.highestQualification),
    highestQualificationDetail: str(employee.highestQualificationDetail),
    bankName: str(employee.bankName),
    bankAccountNo: toBankAccountInput(employee.bankAccountNo ?? ""),
    bankIfsc: toIfscInput(employee.bankIfsc ?? ""),
    dob: toIsoDateOnly(employee.dob),
    dateOfJoining: toIsoDateOnly(employee.dateOfJoining),
    dateOfLeaving: toIsoDateOnly(employee.dateOfLeaving),
    resignationReason: str(employee.resignationReason),
    managerId: str(employee.managerId),
  };
}

export function canManageEmployeeExit(roleName?: string | null): boolean {
  return EXIT_MANAGER_ROLES.includes(String(roleName || "").toUpperCase());
}

export function canEditEmployeeAssignments(
  isAdmin: boolean,
  employeeRoleName?: string | null,
): boolean {
  return isAdmin && isProgramStaffRole(normalizeRoleCode(employeeRoleName));
}

export function extractEmployeeAssignments(employee: EmployeeDetail | null | undefined): {
  schools: EmployeeReference[];
  centres: EmployeeReference[];
  programs: EmployeeReference[];
} {
  const clean = (items: (EmployeeReference | null | undefined)[]) =>
    items.filter(Boolean) as EmployeeReference[];
  return {
    schools: clean((employee?.managedSchools || []).map((item) => item?.school)),
    centres: clean((employee?.managedCentres || []).map((item) => item?.centre)),
    programs: clean((employee?.managedLivelihoodPrograms || []).map((item) => item?.program)),
  };
}

export interface EmployeeFormValidation {
  fieldErrors: Partial<Record<keyof EmployeeFormState, string>>;
  firstError: string | null;
}

/** Mirrors handleSave() validation rules and ordering from the web page. */
export function validateEmployeeForm(
  form: EmployeeFormState,
  { canManageExit }: { canManageExit: boolean },
): EmployeeFormValidation {
  const fieldErrors: Partial<Record<keyof EmployeeFormState, string>> = {};
  const orderedErrors: (string | null)[] = [];
  const add = (field: keyof EmployeeFormState, message: string | null) => {
    orderedErrors.push(message);
    if (message) fieldErrors[field] = message;
  };

  add("name", validatePersonName(form.name, { required: true }));
  add("email", validateEmail(form.email, { required: true }));
  add("mobile", validateMobile(form.mobile, { required: true }));
  add("department", validateRequired(form.department, "Department"));
  add(
    "dateOfJoining",
    validateDateNotFuture(form.dateOfJoining, { required: true, label: "Date of joining" }),
  );
  add("gender", validateRequired(form.gender, "Gender"));
  add("dob", validateDateNotFuture(form.dob, { required: true, label: "Date of birth" }));
  add("maritalStatus", validateRequired(form.maritalStatus, "Marital status"));
  add("bloodGroup", validateRequired(form.bloodGroup, "Blood group"));
  add("state", validateRequired(form.state, "State"));
  add("district", validateRequired(form.district, "District"));
  add("block", validateRequired(form.block, "Block"));
  add("village", validateRequired(form.village, "City / Village"));
  add(
    "emergencyContactName",
    validatePersonName(form.emergencyContactName, { required: true }),
  );
  add("emergencyContactPhone", validateMobile(form.emergencyContactPhone, { required: true }));
  add("aadharNumber", validateAadhaar(form.aadharNumber, { required: true }));
  add("panCard", validatePan(form.panCard, { required: true }));
  add("voterId", validateVoterId(form.voterId, { required: true }));
  add("highestQualification", validateRequired(form.highestQualification, "Highest qualification"));
  if (form.highestQualification === "Other") {
    add(
      "highestQualificationDetail",
      validateRequired(form.highestQualificationDetail, "Specify qualification"),
    );
  }
  add("bankName", validateRequired(form.bankName, "Bank name"));
  add("bankAccountNo", validateBankAccount(form.bankAccountNo, { required: true }));
  add("bankIfsc", validateIfsc(form.bankIfsc, { required: true }));

  if (canManageExit) {
    add("dateOfLeaving", validateDateNotFuture(form.dateOfLeaving, { label: "Date of leaving" }));
    if (form.dateOfLeaving) {
      add("resignationReason", validateRequired(form.resignationReason, "Reason for leaving"));
    } else if (form.resignationReason) {
      add(
        "resignationReason",
        "Date of leaving is required when a reason is provided.",
      );
    }
    add(
      "dateOfLeaving",
      validateDateOrder(form.dateOfJoining, form.dateOfLeaving, {
        startLabel: "Date of joining",
        endLabel: "Date of leaving",
      }),
    );
  }

  return { fieldErrors, firstError: firstError(orderedErrors) };
}

/** Builds the PATCH payload, dropping fields the current user cannot change. */
export function buildEmployeeUpdatePayload(
  form: EmployeeFormState,
  { canManageExit, isAdmin }: { canManageExit: boolean; isAdmin: boolean },
): EmployeeUpdatePayload {
  const payload: EmployeeUpdatePayload = {
    ...form,
    address: composeProfileAddress(form),
  };
  if (!canManageExit) {
    delete payload.dateOfLeaving;
    delete payload.resignationReason;
  }
  if (!isAdmin) {
    delete payload.managerId;
  }
  return payload;
}

/** True when the HR detail page should hand off to the linked fellow profile. */
export function shouldRedirectToFellow(
  employee: EmployeeDetail | null | undefined,
  canViewFellows: boolean,
): boolean {
  return Boolean(employee?.fellow?.id && canViewFellows);
}

/**
 * Tab visibility mirrors the web page: Team CheckIn is only for the owner,
 * ADMIN, or the employee's direct reporting manager; Leave Details requires
 * leave read permission.
 */
export function canViewEmployeeTeamCheckIn({
  employee,
  currentUserId,
  isAdmin,
}: {
  employee: EmployeeDetail | null | undefined;
  currentUserId?: string | null;
  isAdmin: boolean;
}): boolean {
  if (isAdmin) return true;
  if (!employee?.id || !currentUserId) return false;
  return currentUserId === employee.id || currentUserId === employee.managerId;
}
