// Organisation-wide option lists shared by HR, Admin and self-service forms.
// Mirrored from aman_foundation/src/lib/organization.js.

export const DEPARTMENTS = [
  "Executive Office",
  "Education",
  "Livelihood",
  "Operations",
  "Human Resources",
  "Finance & Accounts",
  "Monitoring & Evaluation",
];

// Departments that make the most sense for each role. These are shown first
// (and used as a default) but users can still pick any department.
export const OTHER_QUALIFICATION = "Other";

export const QUALIFICATIONS = [
  "Below 10th",
  "10th Pass",
  "12th Pass",
  "Diploma",
  "Bachelor's Degree",
  "Master's Degree",
  "M.Phil",
  "PhD",
  "Other",
];

export const ROLE_DEPARTMENTS: Record<string, string[]> = {
  ADMIN: ["Executive Office"],
  PROGRAM_DIRECTOR: ["Executive Office"],
  PROGRAM_LEAD: ["Education", "Livelihood", "Operations"],
  PROGRAM_MANAGER: ["Education", "Livelihood", "Operations"],
  PROGRAM_COORDINATOR: ["Education", "Livelihood", "Operations"],
  FIELD_EXECUTIVE: ["Education", "Livelihood"],
  CLASS_ASSISTANT: ["Education", "Livelihood"],
  FELLOW: ["Education", "Livelihood"],
  HR: ["Human Resources"],
  ACCOUNTANT: ["Finance & Accounts"],
};

export function getSuggestedDepartments(roleName?: string | null): string[] {
  if (!roleName) return [];
  return ROLE_DEPARTMENTS[roleName] || [];
}

export function getDefaultDepartment(roleName?: string | null): string {
  return getSuggestedDepartments(roleName)[0] || "";
}

/** Ensures a legacy department value is still selectable if it is not in the list. */
export function getDepartmentOptions(roleName?: string | null, currentValue?: string | null) {
  const suggested = getSuggestedDepartments(roleName);
  const others = DEPARTMENTS.filter((dept) => !suggested.includes(dept));
  const legacy =
    currentValue && !DEPARTMENTS.includes(currentValue) ? [currentValue] : [];
  return { suggested, others: [...others, ...legacy] };
}

/** All department choices with role-appropriate options listed first. */
export function getDepartmentChoices(roleName?: string | null): string[] {
  const suggested = getSuggestedDepartments(roleName);
  return [...suggested, ...DEPARTMENTS.filter((dept) => !suggested.includes(dept))];
}
