/**
 * Maps web notification links (e.g. `/hr/<id>`, `/admin?tab=approvals`) to
 * the closest mobile route. Unknown links simply mark the notification read.
 */
export function resolveNotificationRoute(
  link?: string | null,
): string | null {
  if (!link) return null;
  const [rawPath, rawQuery = ""] = String(link).split("#")[0].split("?");
  const path = rawPath;
  const query = new URLSearchParams(rawQuery);
  const recordId = (prefix: string) => {
    if (!path.startsWith(prefix)) return null;
    const rest = path.slice(prefix.length).replace(/^\/+/, "");
    const first = rest.split("/")[0];
    return first || null;
  };

  const tabParam = query.get("tab");
  const withTab = (route: string) =>
    tabParam ? `${route}?tab=${encodeURIComponent(tabParam)}` : route;

  if (path.startsWith("/profile")) return withTab("/profile");
  if (path.startsWith("/admin")) return "/admin_access_control";

  if (path.startsWith("/hr/leaves")) return "/leaves";
  if (path.startsWith("/hr/attendance")) {
    const attendanceUserId = recordId("/hr/attendance/");
    return attendanceUserId ? `/attendance/${attendanceUserId}` : "/hr_attendance";
  }
  const hrId = recordId("/hr/");
  if (hrId) return withTab(`/employee/${hrId}`);
  if (path === "/hr" || path === "/hr/") return "/hr_employee_management";

  if (path.startsWith("/fellow-observations/pm-reflection")) return "/PM Reflection";
  if (path.startsWith("/fellow-observations/fellow-performance")) {
    return "/PerformanceTracking";
  }

  const fellowId = recordId("/education/fellows/") || recordId("/fellows/");
  if (fellowId) return `/fellow/${fellowId}`;
  const schoolId = recordId("/education/schools/") || recordId("/schools/");
  if (schoolId) return `/school/${schoolId}`;
  const studentId = recordId("/education/students/") || recordId("/students/");
  if (studentId) return `/student/${studentId}`;
  const centreStudentId = recordId("/education/after-school-students/");
  if (centreStudentId) return `/after-school-student/${centreStudentId}`;
  const centreId = recordId("/education/after-school-centres/");
  if (centreId) return `/centre/${centreId}`;

  if (path.startsWith("/education/fellows")) return "/education_fellows_module";
  if (path.startsWith("/education/schools")) return "/education_schools_module";
  if (path.startsWith("/education/students")) return "/education_students_module";
  if (path.startsWith("/education/after-school-students")) return "/after-school-students";
  if (path.startsWith("/education/after-school-centres")) return "/after-school-centres";
  if (path.startsWith("/education/pta")) return "/education_pta_programs";
  if (path.startsWith("/education")) return "/education_management_hub";

  if (path === "/reimbursements/manage" || path.startsWith("/reimbursements/manage/")) {
    return "/Reimbursement Management?scope=manage";
  }
  if (path === "/reimbursements" || path === "/reimbursements/") {
    return "/Reimbursement Management?scope=mine";
  }
  if (path.startsWith("/reimbursements/")) {
    const id = recordId("/reimbursements/");
    return id
      ? `/reimbursement/${id}`
      : "/Reimbursement Management?scope=mine";
  }
  if (path === "/travel/manage" || path === "/travel/manage/") {
    return "/travel_management";
  }
  if (path.startsWith("/travel")) {
    const id = recordId("/travel-requests/") || recordId("/travel/");
    return id ? `/travel/${id}` : "/travel";
  }
  const taskId = recordId("/tasks/") || query.get("task");
  if (path.startsWith("/tasks")) return taskId ? `/task/${taskId}` : "/task";

  const participantId = recordId("/participants/") || recordId("/beneficiaries/");
  if (participantId && participantId !== "village-assessments") return `/participant/${participantId}`;
  if (path.startsWith("/participants") || path.startsWith("/beneficiaries")) {
    return "/beneficiary_master_profile";
  }

  if (
    path.startsWith("/livelihood/farm") ||
    path.startsWith("/livelihood/sugarcane")
  ) {
    return "/livelihood_sugarcane_cultivation";
  }
  if (
    path.startsWith("/livelihood/non-farm") ||
    path.startsWith("/livelihood/goat")
  ) {
    return "/livelihood_goat_rearing_1";
  }
  const programId = recordId("/livelihood/programs/");
  if (programId) return `/program/${programId}`;
  if (path.startsWith("/livelihood/integrated")) return "/livelihood_integrated_programs";
  if (path.startsWith("/livelihood")) return "/livelihood_management_hub";

  return null;
}
