// Permission-driven navigation, mirrored from the web app
// (aman_foundation/src/lib/dashboardRegistry.js + dashboardSections.js).
// Web permission keys are kept so the backend's effective-permission map can
// be used directly; only the destination routes differ on mobile.

import type { NavTone } from "@/constants/appTheme";
import { isProgramStaffRole, normalizeRoleCode } from "./roles";

export type CanFn = (
  page?: string | null,
  action?: "READ" | "WRITE",
) => boolean;

export interface NavLink {
  key: string;
  label: string;
  icon: string;
  route: string;
  page?: string;
  default?: boolean;
}

export interface NavSection {
  id: string;
  title: string;
  icon: string;
  tone: NavTone;
  links: NavLink[];
}

export interface SidebarSection {
  id: string;
  title: string;
  icon: string;
  links: NavLink[];
}

export interface SearchItem {
  label: string;
  route: string;
  icon: string;
  category: string;
}

export interface KpiDefinition {
  key: string;
  label: string;
  icon: string;
  tone: NavTone;
}

// ============================================
// DASHBOARD QUICK-LINK REGISTRY (web parity)
// ============================================
const TASK_LINKS: NavLink[] = [
  {
    key: "tasks.mine",
    label: "My Tasks",
    icon: "checklist",
    route: "/task",
    page: "tasks",
  },
];

const EDUCATION_LINKS: NavLink[] = [
  {
    key: "education.students",
    label: "Students",
    icon: "groups",
    route: "/education_students_module",
    page: "education-students",
  },
  {
    key: "education.schools",
    label: "Schools",
    icon: "school",
    route: "/education_schools_module",
    page: "education-schools",
  },
  {
    key: "education.after-school-students",
    label: "After School Students",
    icon: "groups",
    route: "/after-school-students",
    page: "education-after-school-students",
  },
  {
    key: "education.after-school-centres",
    label: "After Schools",
    icon: "cottage",
    route: "/after-school-centres",
    page: "education-after-school-centres",
  },
  {
    key: "education.pta",
    label: "PTA & Programs",
    icon: "event",
    route: "/education_pta_programs",
    page: "education-pta",
  },
  {
    key: "education.fellows",
    label: "Fellows",
    icon: "badge",
    route: "/education_fellows_module",
    page: "education-fellows",
  },
  {
    key: "observations.pm-reflection",
    label: "PM Reflection",
    icon: "rate-review",
    route: "/PM Reflection",
    page: "fellow-observations-pm-reflection",
  },
  {
    key: "observations.fellow-performance",
    label: "Fellow Performance",
    icon: "monitoring",
    route: "/PerformanceTracking",
    page: "fellow-observations-fellow-performance",
  },
];

const LIVELIHOOD_LINKS: NavLink[] = [
  {
    key: "livelihood.farm",
    label: "Farm Programs",
    icon: "agriculture",
    route: "/livelihood_sugarcane_cultivation",
    page: "livelihood-farm",
  },
  {
    key: "livelihood.non-farm",
    label: "Non-Farm Programs",
    icon: "pets",
    route: "/livelihood_goat_rearing_1",
    page: "livelihood-non-farm",
  },
  {
    key: "livelihood.integrated",
    label: "Integrated Programs",
    icon: "account-tree",
    route: "/livelihood_integrated_programs",
    page: "livelihood-integrated",
  },
  {
    key: "livelihood.beneficiaries",
    label: "Participants",
    icon: "volunteer-activism",
    route: "/beneficiary_master_profile",
    page: "participants",
  },
  {
    key: "livelihood.village-assessments",
    label: "Village Assessments",
    icon: "holiday-village",
    route: "/village-assessments",
    page: "participants",
  },
];

const HR_LINKS: NavLink[] = [
  {
    key: "hr.employees",
    label: "Employees",
    icon: "group",
    route: "/hr_employee_management",
    page: "employees",
  },
  {
    key: "hr.attendance",
    label: "Attendance Logs",
    icon: "co-present",
    route: "/hr_attendance",
    page: "attendance",
  },
  {
    key: "hr.leaves",
    label: "Leave Management",
    icon: "event-note",
    route: "/leaves",
    page: "leaves",
  },
];

const MANAGEMENT_LINKS: NavLink[] = [
  { key: "management.travel", label: "Travel Management", icon: "flight-takeoff", route: "/travel_management", page: "travel-management" },
  { key: "management.reimbursements", label: "Reimbursement Management", icon: "approval", route: "/Reimbursement Management?scope=manage", page: "reimbursement-management" },
];

const SIDEBAR_MANAGEMENT_LINKS: NavLink[] = [
  { key: "self.travel", label: "Travel", icon: "flight", route: "/travel", page: "travel" },
  { key: "management.travel", label: "Travel Management", icon: "flight-takeoff", route: "/travel_management", page: "travel-management" },
  { key: "self.reimbursements", label: "Reimbursements", icon: "receipt-long", route: "/Reimbursement Management?scope=mine", page: "reimbursements" },
  { key: "management.reimbursements", label: "Reimbursement Management", icon: "approval", route: "/Reimbursement Management?scope=manage", page: "reimbursement-management" },
];

const ADMIN_LINKS: NavLink[] = [
  {
    key: "admin.assets",
    label: "Assets",
    icon: "inventory-2",
    route: "/assets",
    page: "assets",
  },
  {
    key: "admin.access",
    label: "Admin & Access",
    icon: "admin-panel-settings",
    route: "/admin_access_control",
    page: "admin",
  },
];

const SELF_SERVICE_LINKS: NavLink[] = [
  {
    key: "self.leaves",
    label: "My Leaves",
    icon: "event-available",
    route: "/leaves",
    page: "leaves",
  },
  {
    key: "self.travel",
    label: "Travel",
    icon: "flight",
    route: "/travel",
    page: "travel",
  },
  {
    key: "self.reimbursements",
    label: "Reimbursements",
    icon: "receipt-long",
    route: "/Reimbursement Management?scope=mine",
    page: "reimbursements",
  },
];

const WORKSPACE_LINKS: NavLink[] = [
  {
    key: "workspace.profile",
    label: "My Profile",
    icon: "person",
    route: "/profile",
  },
];

export const DASHBOARD_GROUPS: Record<string, NavSection> = {
  workspace: {
    id: "workspace",
    title: "My Profile",
    icon: "person",
    tone: "sky",
    links: WORKSPACE_LINKS,
  },
  tasks: {
    id: "tasks",
    title: "Tasks",
    icon: "checklist",
    tone: "violet",
    links: TASK_LINKS,
  },
  education: {
    id: "education",
    title: "Education",
    icon: "school",
    tone: "emerald",
    links: EDUCATION_LINKS,
  },
  livelihood: {
    id: "livelihood",
    title: "Livelihood",
    icon: "agriculture",
    tone: "amber",
    links: LIVELIHOOD_LINKS,
  },
  hr: {
    id: "hr",
    title: "HR",
    icon: "diversity-3",
    tone: "violet",
    links: HR_LINKS,
  },
  management: {
    id: "management",
    title: "Management",
    icon: "approval",
    tone: "slate",
    links: MANAGEMENT_LINKS,
  },
  admin: {
    id: "admin",
    title: "Administration",
    icon: "admin-panel-settings",
    tone: "slate",
    links: ADMIN_LINKS,
  },
  selfService: {
    id: "selfService",
    title: "Self Service",
    icon: "badge",
    tone: "sky",
    links: SELF_SERVICE_LINKS,
  },
};

const permitted = (links: NavLink[], can: CanFn): NavLink[] =>
  links.filter((link) => !link.page || can(link.page));

// ============================================
// DEFAULT QUICK-LINK SELECTION (web parity)
// ============================================
export function getDefaultLinkKeys(role?: string | null): string[] {
  const code = normalizeRoleCode(role);
  const isAdmin = code === "ADMIN";
  const isFellow = code === "FELLOW";
  const isProgramRole = isProgramStaffRole(role);

  const keys: string[] = [];

  const educationLinks = isFellow
    ? EDUCATION_LINKS.filter(
        (link) =>
          link.key !== "education.fellows" && link.key !== "education.pta",
      )
    : EDUCATION_LINKS;

  keys.push(...educationLinks.map((link) => link.key));
  keys.push(...LIVELIHOOD_LINKS.map((link) => link.key));

  if (isAdmin) {
    keys.push(...HR_LINKS.map((link) => link.key));
    keys.push(...MANAGEMENT_LINKS.map((link) => link.key));
    keys.push(...TASK_LINKS.map((link) => link.key));
    keys.push(...ADMIN_LINKS.map((link) => link.key));
  } else {
    if (isFellow) {
      keys.push(...WORKSPACE_LINKS.map((link) => link.key));
    }
    if (code === "HR" || isProgramRole) {
      keys.push(...HR_LINKS.map((link) => link.key));
    }
    if (isProgramRole) {
      keys.push(...MANAGEMENT_LINKS.map((link) => link.key));
    }
    keys.push(
      ...SELF_SERVICE_LINKS.filter((link) => link.default !== false).map(
        (link) => link.key,
      ),
    );
    keys.push(...TASK_LINKS.map((link) => link.key));
  }

  return [...new Set(keys)];
}

// ============================================
// DASHBOARD SECTIONS
// ============================================
export function getDashboardSections(
  role: string | null | undefined,
  can: CanFn,
  allowedLinkKeys?: string[] | null,
): NavSection[] {
  const code = normalizeRoleCode(role);
  const isAdmin = code === "ADMIN";
  const isFellow = code === "FELLOW";

  const allowed = new Set(
    Array.isArray(allowedLinkKeys)
      ? allowedLinkKeys
      : getDefaultLinkKeys(role),
  );

  const pick = (links: NavLink[]) =>
    links.filter(
      (link) => allowed.has(link.key) && (!link.page || can(link.page)),
    );

  const sections: NavSection[] = [];
  const push = (group: NavSection, links: NavLink[]) => {
    if (links.length > 0) sections.push({ ...group, links });
  };

  if (isFellow) {
    push(DASHBOARD_GROUPS.workspace, pick(WORKSPACE_LINKS));
  }

  push(DASHBOARD_GROUPS.education, pick(EDUCATION_LINKS));
  push(DASHBOARD_GROUPS.livelihood, pick(LIVELIHOOD_LINKS));

  if (isAdmin) {
    const adminLinks = pick([
      ...HR_LINKS,
      ...MANAGEMENT_LINKS,
      ...TASK_LINKS,
      ...ADMIN_LINKS,
    ]).map((link) =>
      link.key === "tasks.mine" ? { ...link, label: "All Tasks" } : link,
    );

    if (adminLinks.length > 0) {
      sections.push({
        id: "administration",
        title: "Administration",
        icon: "admin-panel-settings",
        tone: "slate",
        links: adminLinks,
      });
    }

    push(
      DASHBOARD_GROUPS.selfService,
      pick(SELF_SERVICE_LINKS).filter((link) => link.key !== "self.travel"),
    );
  } else {
    push(DASHBOARD_GROUPS.hr, pick(HR_LINKS));
    push(DASHBOARD_GROUPS.management, pick(MANAGEMENT_LINKS));

    const selfLinks = pick([...SELF_SERVICE_LINKS, ...TASK_LINKS]).map(
      (link) =>
        link.key === "self.leaves" && !isFellow
          ? { ...link, label: "Leave Application" }
          : link,
    );
    push(DASHBOARD_GROUPS.selfService, selfLinks);

    const adminLinks = pick(ADMIN_LINKS);
    if (adminLinks.length > 0) {
      sections.push({
        id: "administration",
        title: "Administration",
        icon: "admin-panel-settings",
        tone: "slate",
        links: adminLinks,
      });
    }
  }

  return sections.filter((section) => section.links.length > 0);
}

// ============================================
// SIDEBAR
// ============================================
// Exact Education submenu order from the web Sidebar.js.
const SIDEBAR_EDUCATION_LINKS: NavLink[] = [
  { key: "education.hub", label: "Hub Overview", icon: "dashboard", route: "/education_management_hub", page: "education-hub" },
  { key: "education.fellows", label: "Fellows", icon: "badge", route: "/education_fellows_module", page: "education-fellows" },
  { key: "education.students", label: "Students", icon: "groups", route: "/education_students_module", page: "education-students" },
  { key: "education.schools", label: "Schools", icon: "school", route: "/education_schools_module", page: "education-schools" },
  { key: "education.after-school-students", label: "After School Students", icon: "escalator-warning", route: "/after-school-students", page: "education-after-school-students" },
  { key: "education.after-school-centres", label: "After School Centres", icon: "cottage", route: "/after-school-centres", page: "education-after-school-centres" },
  { key: "education.pta", label: "PTA and Programs", icon: "event", route: "/education_pta_programs", page: "education-pta" },
];

const SIDEBAR_LIVELIHOOD_LINKS: NavLink[] = [
  { key: "livelihood.hub", label: "Hub Overview", icon: "dashboard", route: "/livelihood_management_hub", page: "livelihood-hub" },
  { key: "livelihood.farm", label: "Farm Programs", icon: "agriculture", route: "/livelihood_sugarcane_cultivation", page: "livelihood-farm" },
  { key: "livelihood.non-farm", label: "Non-Farm Programs", icon: "pets", route: "/livelihood_goat_rearing_1", page: "livelihood-non-farm" },
  { key: "livelihood.integrated", label: "Integrated Programs", icon: "account-tree", route: "/livelihood_integrated_programs", page: "livelihood-integrated" },
  { key: "livelihood.beneficiaries", label: "Participants", icon: "volunteer-activism", route: "/beneficiary_master_profile", page: "participants" },
];

const SIDEBAR_OBSERVATION_LINKS: NavLink[] = EDUCATION_LINKS.filter(
  (link) =>
    link.key === "observations.pm-reflection" ||
    link.key === "observations.fellow-performance",
);

export function getSidebarSections(
  role: string | null | undefined,
  can: CanFn,
): SidebarSection[] {
  const code = normalizeRoleCode(role);
  const isAdmin = code === "ADMIN";
  const isFellow = code === "FELLOW";

  const sections: SidebarSection[] = [];

  const main: NavLink[] = [
    { key: "nav.dashboard", label: "Dashboard", icon: "dashboard", route: "/" },
  ];
  if (can("tasks")) main.push(TASK_LINKS[0]);
  if (can("assets")) main.push({ key: "nav.assets", label: "Assets", icon: "inventory-2", route: "/assets", page: "assets" });
  sections.push({ id: "main", title: "Main", icon: "dashboard", links: main });

  const educationLinks = SIDEBAR_EDUCATION_LINKS.filter((link) => {
    if (
      isFellow &&
      ["education.hub", "education.fellows", "education.pta"].includes(link.key)
    ) {
      return false;
    }
    return !link.page || can(link.page);
  });
  if (educationLinks.length > 0) {
    sections.push({
      id: "education",
      title: "Education",
      icon: "school",
      links: educationLinks,
    });
  }

  const observationLinks = permitted(SIDEBAR_OBSERVATION_LINKS, can);
  if (observationLinks.length > 0) {
    sections.push({
      id: "fellow-observations",
      title: "Fellow Observations",
      icon: "rate-review",
      links: observationLinks,
    });
  }

  const livelihoodLinks = permitted(SIDEBAR_LIVELIHOOD_LINKS, can);
  if (livelihoodLinks.length > 0) {
    sections.push({
      id: "livelihood",
      title: "Livelihood",
      icon: "agriculture",
      links: livelihoodLinks,
    });
  }

  const hrLinks = permitted(HR_LINKS, can);
  if (hrLinks.length > 0) {
    sections.push({ id: "hr", title: "HR", icon: "group", links: hrLinks });
  }

  const managementLinks = permitted(SIDEBAR_MANAGEMENT_LINKS, can).filter((link) => {
    if (isAdmin && (link.key === "self.travel" || link.key === "self.reimbursements")) return false;
    return true;
  });
  if (managementLinks.length > 0) {
    sections.push({ id: "management", title: "Management", icon: "approval", links: managementLinks });
  }

  const adminLinks = permitted(ADMIN_LINKS, can).filter((link) => link.key !== "admin.assets");
  if (adminLinks.length > 0) {
    sections.push({ id: "admin", title: "Administration", icon: "admin-panel-settings", links: adminLinks });
  }

  // Keep My Profile consistently near the top of the drawer for every role.
  const workspace = { id: "workspace", title: "Account", icon: "person", links: WORKSPACE_LINKS };
  sections.splice(1, 0, workspace);

  return sections.filter((section) => section.links.length > 0);
}

// ============================================
// SEARCH
// ============================================
export function getSearchItems(
  role: string | null | undefined,
  can: CanFn,
): SearchItem[] {
  const items = new Map<string, SearchItem>();

  const add = (links: NavLink[], category: string) => {
    links.forEach((link) => {
      const id = `${link.route}|${link.label}`;
      if (!items.has(id)) {
        items.set(id, {
          label: link.label,
          route: link.route,
          icon: link.icon,
          category,
        });
      }
    });
  };

  getSidebarSections(role, can).forEach((section) =>
    add(section.links, section.title),
  );
  getDashboardSections(role, can).forEach((section) =>
    add(section.links, section.title),
  );

  return Array.from(items.values());
}

// ============================================
// KPIs
// ============================================
const KPI_DEFINITIONS: KpiDefinition[] = [
  { key: "students", label: "Students", icon: "groups", tone: "emerald" },
  { key: "schools", label: "Schools", icon: "school", tone: "emerald" },
  {
    key: "afterSchoolStudents",
    label: "After School Students",
    icon: "groups",
    tone: "emerald",
  },
  {
    key: "afterSchools",
    label: "After Schools",
    icon: "cottage",
    tone: "emerald",
  },
  { key: "fellows", label: "Fellows", icon: "badge", tone: "sky" },
  {
    key: "beneficiaries",
    label: "Participants",
    icon: "volunteer-activism",
    tone: "amber",
  },
  {
    key: "farmPrograms",
    label: "Farm Programs",
    icon: "agriculture",
    tone: "amber",
  },
  {
    key: "nonFarmPrograms",
    label: "Non-Farm Programs",
    icon: "pets",
    tone: "amber",
  },
  {
    key: "integratedPrograms",
    label: "Integrated Programs",
    icon: "account-tree",
    tone: "indigo",
  },
];

const FELLOW_KPI_KEYS = [
  "schools",
  "afterSchools",
  "students",
  "afterSchoolStudents",
];

const PROGRAM_KPI_KEYS = [
  "schools",
  "afterSchools",
  "students",
  "afterSchoolStudents",
  "fellows",
  "farmPrograms",
  "nonFarmPrograms",
  "integratedPrograms",
  "beneficiaries",
];

const DEFAULT_KPI_KEYS = [
  "students",
  "schools",
  "afterSchoolStudents",
  "afterSchools",
  "fellows",
  "beneficiaries",
  "farmPrograms",
  "nonFarmPrograms",
  "integratedPrograms",
];

function kpiKeysForRole(role?: string | null): string[] {
  const code = normalizeRoleCode(role);
  if (code === "FELLOW") return FELLOW_KPI_KEYS;
  if (isProgramStaffRole(role)) return PROGRAM_KPI_KEYS;
  return DEFAULT_KPI_KEYS;
}

export function getDashboardKpiConfig(
  role: string | null | undefined,
  allowedKpiKeys?: string[] | null,
): KpiDefinition[] {
  const code = normalizeRoleCode(role);
  const baseKeys = kpiKeysForRole(role);
  const keys = Array.isArray(allowedKpiKeys) ? allowedKpiKeys : baseKeys;

  const labelOverrides: Record<string, string> = {};
  if (code === "FELLOW") {
    labelOverrides.schools = "Assigned Schools";
    labelOverrides.afterSchools = "Assigned After Schools";
  } else if (isProgramStaffRole(role)) {
    labelOverrides.schools = "Managed Schools";
    labelOverrides.afterSchools = "Managed After Schools";
  }

  return KPI_DEFINITIONS.filter((kpi) => keys.includes(kpi.key)).map((kpi) => ({
    ...kpi,
    label: labelOverrides[kpi.key] ?? kpi.label,
  }));
}
