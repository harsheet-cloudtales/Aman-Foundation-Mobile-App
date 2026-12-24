// Pure (client-safe) permission catalog.
// Mirrored from aman_foundation/src/lib/permissionCatalog.js so Admin & Access
// permission modals use the same groups, labels and ordering as the web app.

export interface PermissionGroup {
  id: string;
  label: string;
  order: number;
}

export interface PermissionPage {
  key: string;
  label: string;
  group: string;
  order: number;
  routes: string[];
}

export const PERMISSION_GROUPS: PermissionGroup[] = [
  { id: "general", label: "General", order: 10 },
  { id: "hr", label: "HR", order: 20 },
  { id: "education", label: "Education", order: 30 },
  { id: "fellow-observations", label: "Fellow Observations", order: 40 },
  { id: "livelihood", label: "Livelihood", order: 50 },
];

export const PERMISSION_PAGES: PermissionPage[] = [
  // General
  { key: "tasks", label: "Tasks", group: "general", order: 10, routes: ["/tasks"] },
  { key: "assets", label: "Assets", group: "general", order: 20, routes: ["/assets"] },
  { key: "travel", label: "Travel", group: "general", order: 40, routes: ["/travel"] },
  {
    key: "travel-management",
    label: "Travel Management",
    group: "general",
    order: 50,
    routes: ["/travel/manage"],
  },
  {
    key: "reimbursements",
    label: "Reimbursements",
    group: "general",
    order: 60,
    routes: ["/reimbursements"],
  },
  {
    key: "reimbursement-management",
    label: "Reimbursement Management",
    group: "general",
    order: 70,
    routes: ["/reimbursements/manage"],
  },
  {
    key: "admin",
    label: "Admin & Access",
    group: "general",
    order: 80,
    routes: ["/admin"],
  },

  // HR
  { key: "employees", label: "Employees", group: "hr", order: 10, routes: ["/hr"] },
  {
    key: "attendance",
    label: "Attendance Logs",
    group: "hr",
    order: 20,
    routes: ["/hr/attendance", "/attendance"],
  },
  {
    key: "leaves",
    label: "Leave Management",
    group: "hr",
    order: 30,
    routes: ["/hr/leaves"],
  },

  // Education
  {
    key: "education-hub",
    label: "Hub Overview",
    group: "education",
    order: 10,
    routes: ["/education"],
  },
  {
    key: "education-fellows",
    label: "Fellows",
    group: "education",
    order: 20,
    routes: ["/education/fellows"],
  },
  {
    key: "education-students",
    label: "Students",
    group: "education",
    order: 30,
    routes: ["/education/students"],
  },
  {
    key: "education-schools",
    label: "Schools",
    group: "education",
    order: 40,
    routes: ["/education/schools"],
  },
  {
    key: "education-after-school-students",
    label: "After School Students",
    group: "education",
    order: 50,
    routes: ["/education/after-school-students"],
  },
  {
    key: "education-after-school-centres",
    label: "After School Centres",
    group: "education",
    order: 60,
    routes: ["/education/after-school-centres"],
  },
  {
    key: "education-pta",
    label: "PTA & Programs",
    group: "education",
    order: 70,
    routes: ["/education/pta"],
  },

  // Fellow Observations
  {
    key: "fellow-observations-pm-reflection",
    label: "PM Reflection",
    group: "fellow-observations",
    order: 10,
    routes: ["/fellow-observations/pm-reflection"],
  },
  {
    key: "fellow-observations-fellow-performance",
    label: "Fellow Performance",
    group: "fellow-observations",
    order: 20,
    routes: ["/fellow-observations/fellow-performance"],
  },

  // Livelihood
  {
    key: "livelihood-hub",
    label: "Hub Overview",
    group: "livelihood",
    order: 10,
    routes: ["/livelihood"],
  },
  {
    key: "livelihood-farm",
    label: "Farm Programs",
    group: "livelihood",
    order: 20,
    routes: ["/livelihood/farm", "/livelihood/sugarcane"],
  },
  {
    key: "livelihood-non-farm",
    label: "Non-Farm Programs",
    group: "livelihood",
    order: 30,
    routes: ["/livelihood/non-farm", "/livelihood/goat-rearing"],
  },
  {
    key: "livelihood-integrated",
    label: "Integrated Programs",
    group: "livelihood",
    order: 35,
    routes: ["/livelihood/integrated"],
  },
  {
    key: "participants",
    label: "Participants",
    group: "livelihood",
    order: 40,
    routes: ["/participants", "/participants/village-assessments", "/beneficiaries"],
  },
];

/** Editable pages grouped for the permission modals, in display order. */
export const PERMISSION_GROUPS_WITH_PAGES = PERMISSION_GROUPS.map((group) => ({
  ...group,
  pages: PERMISSION_PAGES.filter((page) => page.group === group.id).sort(
    (a, b) => a.order - b.order,
  ),
})).filter((group) => group.pages.length > 0);
