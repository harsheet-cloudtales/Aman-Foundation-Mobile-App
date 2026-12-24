// Mirrors aman_foundation/src/lib/academicStatus.js
// Academic progress status is derived purely from attendance percentage.

export const ACADEMIC_STATUSES = [
  "Excelling",
  "On Track",
  "Needs Attention",
  "At Risk",
  "No Data",
] as const;

export type AcademicStatus = (typeof ACADEMIC_STATUSES)[number];

export const PERFORMANCE_FILTERS = [
  "All Performance",
  "Excelling",
  "On Track",
  "Needs Attention",
  "At Risk",
];

export function deriveAcademicStatus(attendance: unknown): AcademicStatus {
  const att = Number(attendance);
  if (attendance === null || attendance === undefined || Number.isNaN(att) || att <= 0) {
    return "No Data";
  }
  if (att >= 85) return "Excelling";
  if (att >= 70) return "On Track";
  if (att >= 50) return "Needs Attention";
  return "At Risk";
}

export const ACADEMIC_STATUS_COLORS: Record<
  AcademicStatus,
  { backgroundColor: string; color: string }
> = {
  Excelling: { backgroundColor: "#7cf8da", color: "#00201a" },
  "On Track": { backgroundColor: "#7cf8da", color: "#00201a" },
  "Needs Attention": { backgroundColor: "#ffdad6", color: "#93000a" },
  "At Risk": { backgroundColor: "#ffdad6", color: "#93000a" },
  "No Data": { backgroundColor: "#edeeef", color: "#3d4945" },
};

export function getAcademicStatusColors(status: AcademicStatus) {
  return ACADEMIC_STATUS_COLORS[status] || ACADEMIC_STATUS_COLORS["No Data"];
}

/** Attendance text/bar colours and glow flag from the web directory. */
export function getAttendanceColors(attendance: unknown) {
  const att = Number.parseFloat(String(attendance ?? 0));
  const color = att > 85 ? "#006857" : att > 70 ? "#3d4945" : "#964900";
  const bar = att > 85 ? "#006857" : att > 70 ? "#006b59" : "#964900";
  return { color, bar, glow: att > 90 };
}
