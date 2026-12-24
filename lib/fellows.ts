// Helpers for the Fellow detail payload from GET /api/fellows/:id.
// Mirrors the derivations in aman_foundation/src/app/education/fellows/[id]/page.js.

export type FellowRecord = Record<string, any>;

export interface AssignedStudent {
  id?: string;
  name?: string | null;
  studentId?: string | null;
  grade?: string | null;
  photoUrl?: string | null;
  school?: { id?: string; name?: string | null } | null;
}

/**
 * Flattens the nested fellow/user payload the same way the web detail page does.
 * Personal fields live under `fellow.user`, with a few legacy fallbacks on the
 * fellow record itself.
 */
export function buildPersonDetails(fellow: FellowRecord | null | undefined): Record<string, any> {
  if (!fellow) return {};
  const fellowUser = fellow.user || {};
  return {
    ...fellowUser,
    name: fellow.name || fellowUser.name,
    email: fellowUser.email || fellow.email,
    mobile: fellowUser.mobile || fellow.phone,
    phone: fellowUser.mobile || fellow.phone,
    dob: fellowUser.dob || fellow.dob,
    gender: fellowUser.gender || fellow.gender,
    address: fellowUser.address || fellow.address,
    avatar: fellowUser.avatar || fellow.avatar,
    dateOfJoining: fellowUser.dateOfJoining,
  };
}

export function getAssignedSchool(fellow: FellowRecord | null | undefined) {
  return fellow?.schools && fellow.schools.length > 0 ? fellow.schools[0].school : null;
}

export function getFellowLocation(fellow: FellowRecord | null | undefined): string {
  if (!fellow) return "Kalgachia";
  const assignedSchool = getAssignedSchool(fellow);
  return fellow.address || (assignedSchool ? assignedSchool.location : "Kalgachia") || "";
}

export function getAssignedStudents(fellow: FellowRecord | null | undefined): AssignedStudent[] {
  return Array.isArray(fellow?.students) ? fellow.students : [];
}

export function getClassGrades(students: AssignedStudent[]): string[] {
  return [...new Set(students.map((student) => student.grade).filter(Boolean))] as string[];
}
