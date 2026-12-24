// Shared models and web-parity rules for the Partner Schools and After School
// Centres pages (aman_foundation/src/app/education/schools/page.js and
// .../after-school-centres/page.js).

import { extractMapEmbedUrl, isValidMapEmbedUrl } from "@/lib/mapUrl";
import { digitsOnly, toMobileInput, toPersonNameInput } from "@/lib/validation";

export type InstitutionKind = "school" | "centre";

export interface InstitutionRecord {
  id: string;
  name: string;
  img?: string | null;
  email?: string | null;
  phone?: string | null;
  principalName?: string | null;
  coordinatorName?: string | null;
  udiseCode?: string | null;
  location?: string | null;
  address?: string | null;
  district?: string | null;
  state?: string | null;
  pincode?: string | null;
  mapUrl?: string | null;
  totalStudents?: number | string | null;
  totalTeachers?: number | string | null;
  enrolled?: number | null;
  programs?: number | { length?: number } | null;
  fellowsCount?: number | null;
  status?: string | null;
}

export interface InstitutionFormState {
  name: string;
  leadName: string;
  udiseCode: string;
  email: string;
  phone: string;
  addressLine: string;
  location: string;
  district: string;
  state: string;
  pincode: string;
  mapUrl: string;
  totalStudents: string;
  totalTeachers: string;
}

export const EMPTY_INSTITUTION_FORM: InstitutionFormState = {
  name: "",
  leadName: "",
  udiseCode: "",
  email: "",
  phone: "",
  addressLine: "",
  location: "",
  district: "",
  state: "",
  pincode: "",
  mapUrl: "",
  totalStudents: "",
  totalTeachers: "",
};

export interface InstitutionConfig {
  kind: InstitutionKind;
  endpoint: string;
  detailPrefix: string;
  permissionPage: string;
  title: string;
  description: string;
  totalLabel: string;
  totalIcon: string;
  rowIcon: string;
  addLabel: string;
  addTitle: string;
  addSubtitle: string;
  searchPlaceholder: string;
  emptyText: string;
  exportSheet: string;
  exportFilename: string;
  leadLabel: string;
  leadFieldLabel: string;
  partnerNoun: string;
  partnerNounPlural: string;
}

export const INSTITUTION_CONFIG: Record<InstitutionKind, InstitutionConfig> = {
  school: {
    kind: "school",
    endpoint: "/api/schools",
    detailPrefix: "/school",
    permissionPage: "education-schools",
    title: "Partner Schools",
    description:
      "Monitoring school profiles, program participation, and geographic impact across targeted regions.",
    totalLabel: "Total Schools",
    totalIcon: "school",
    rowIcon: "school",
    addLabel: "Add School",
    addTitle: "Add New Partner School",
    addSubtitle: "All fields are required except email.",
    searchPlaceholder: "Search schools, principal, UDISE...",
    emptyText: "No partner schools match your search.",
    exportSheet: "Schools",
    exportFilename: "schools_export",
    leadLabel: "Principal",
    leadFieldLabel: "Principal / Headmaster Name",
    partnerNoun: "school",
    partnerNounPlural: "schools",
  },
  centre: {
    kind: "centre",
    endpoint: "/api/after-school-centres",
    detailPrefix: "/centre",
    permissionPage: "education-after-school-centres",
    title: "After School Centres",
    description:
      "Monitoring after school centre profiles, program participation, and geographic impact across targeted regions.",
    totalLabel: "Total Centres",
    totalIcon: "meeting-room",
    rowIcon: "meeting-room",
    addLabel: "Add Centre",
    addTitle: "Add New Partner Centre",
    addSubtitle: "All fields are required except email.",
    searchPlaceholder: "Search centres or coordinators...",
    emptyText: "No partner centres match your search.",
    exportSheet: "Centres",
    exportFilename: "after_school_centres_export",
    leadLabel: "Coordinator",
    leadFieldLabel: "Coordinator Name",
    partnerNoun: "centre",
    partnerNounPlural: "centres",
  },
};

export function institutionLead(record: InstitutionRecord, kind: InstitutionKind): string {
  return (
    (kind === "school" ? record.principalName : record.coordinatorName || record.principalName) ||
    ""
  );
}

export function institutionPrograms(record: InstitutionRecord): number {
  const value = record.programs as unknown;
  if (typeof value === "number") return value;
  if (Array.isArray(value)) return value.length;
  return Number((value as { length?: number } | null)?.length || 0) || 0;
}

export function locationSegments(items: InstitutionRecord[]): string[] {
  const values = items
    .map((item) => (item.location || "").split(",")[0].trim())
    .filter(Boolean);
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

export function filterInstitutions(
  items: InstitutionRecord[],
  kind: InstitutionKind,
  searchQuery: string,
  selectedLocation: string,
): InstitutionRecord[] {
  const term = searchQuery.trim().toLowerCase();
  return items.filter((item) => {
    const locationValue = (item.location || "").toLowerCase();
    const matchesSearch =
      !term ||
      (item.name || "").toLowerCase().includes(term) ||
      (institutionLead(item, kind) || "").toLowerCase().includes(term) ||
      (kind === "school"
        ? (item.udiseCode || "").toLowerCase().includes(term)
        : false) ||
      locationValue.includes(term);
    const matchesLocation =
      selectedLocation === "All" ||
      locationValue.startsWith(selectedLocation.toLowerCase());
    return matchesSearch && matchesLocation;
  });
}

export function sortInstitutionsByName(
  items: InstitutionRecord[],
): InstitutionRecord[] {
  return [...items].sort((a, b) =>
    (a.name || "").localeCompare(b.name || ""),
  );
}

export function formatPincodeLabel(pincode?: string | null): string {
  return pincode ? `PIN ${pincode}` : "";
}

export function institutionFormFromRecord(
  record: InstitutionRecord,
  kind: InstitutionKind,
): InstitutionFormState {
  return {
    ...EMPTY_INSTITUTION_FORM,
    name: record.name || "",
    leadName: institutionLead(record, kind),
    udiseCode: record.udiseCode || "",
    email: record.email || "",
    phone: toMobileInput(record.phone || ""),
    addressLine: record.address || "",
    location: record.location || "",
    district: record.district || "",
    state: record.state || "",
    pincode: record.pincode || "",
    mapUrl: record.mapUrl || "",
    totalStudents:
      record.totalStudents !== null && record.totalStudents !== undefined
        ? String(record.totalStudents)
        : "",
    totalTeachers:
      record.totalTeachers !== null && record.totalTeachers !== undefined
        ? String(record.totalTeachers)
        : "",
  };
}

export function validateInstitutionForm(
  kind: InstitutionKind,
  form: InstitutionFormState,
): string | null {
  const required: [string, string][] =
    kind === "school"
      ? [
          [form.name, "School Name is required."],
          [form.leadName, "Principal / Headmaster Name is required."],
          [form.udiseCode, "UDISE Code is required."],
          [form.phone, "Phone is required."],
          [form.addressLine, "Address Line is required."],
          [form.location, "Location / City is required."],
          [form.district, "District is required."],
          [form.state, "State is required."],
          [form.pincode, "Pincode is required."],
          [form.mapUrl, "Google Maps embed URL is required."],
          [form.totalStudents, "Total Students is required."],
          [form.totalTeachers, "Total Teachers is required."],
        ]
      : [
          [form.name, "Centre Name is required."],
          [form.leadName, "Coordinator Name is required."],
          [form.phone, "Phone is required."],
          [form.location, "Location / City is required."],
          [form.addressLine, "Address is required."],
          [form.mapUrl, "Google Maps embed URL is required."],
          [form.totalStudents, "Total Students is required."],
          [form.totalTeachers, "Total Teachers is required."],
        ];

  for (const [value, message] of required) {
    if (!String(value || "").trim()) return message;
  }

  const email = form.email.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return "Enter a valid email address.";
  }
  if (digitsOnly(form.phone).length !== 10) {
    return "Enter exactly 10 digits for phone, without +91 or spaces.";
  }
  if (kind === "school") {
    if (!/^\d{6}$/.test(form.pincode.trim())) {
      return "Pincode must be exactly 6 digits.";
    }
  }
  if (!isValidMapEmbedUrl(form.mapUrl)) {
    return "Enter a valid Google Maps embed URL or iframe code.";
  }
  return null;
}

export function buildInstitutionPayload(
  kind: InstitutionKind,
  form: InstitutionFormState,
): Record<string, unknown> {
  const common = {
    name: form.name.trim(),
    email: form.email.trim(),
    phone: form.phone.trim(),
    address: form.addressLine.trim(),
    location: form.location.trim(),
    mapUrl: extractMapEmbedUrl(form.mapUrl),
    totalStudents: form.totalStudents,
    totalTeachers: form.totalTeachers,
  };

  if (kind === "school") {
    return {
      ...common,
      principalName: form.leadName.trim(),
      udiseCode: form.udiseCode.trim(),
      district: form.district.trim(),
      state: form.state.trim(),
      pincode: form.pincode.trim(),
    };
  }

  return {
    ...common,
    coordinatorName: form.leadName.trim(),
  };
}

export function institutionExportRows(
  items: InstitutionRecord[],
  kind: InstitutionKind,
): Record<string, string | number>[] {
  if (kind === "school") {
    return items.map((item) => ({
      "School Name": item.name,
      "Principal Name": item.principalName || "",
      "UDISE Code": item.udiseCode || "",
      Email: item.email || "",
      Phone: item.phone || "",
      Location: item.location || "",
      Address: item.address || "",
      District: item.district || "",
      State: item.state || "",
      Pincode: item.pincode || "",
      "Aman Students": item.enrolled ?? 0,
      "School Students": item.totalStudents ?? "",
      "Total Teachers": item.totalTeachers ?? "",
      Programs: institutionPrograms(item),
      "Map URL": item.mapUrl || "",
    }));
  }

  return items.map((item) => ({
    "Centre Name": item.name,
    "Coordinator Name": item.coordinatorName || "",
    Email: item.email || "",
    Phone: item.phone || "",
    Location: item.location || "",
    Address: item.address || "",
    "Aman Students": item.enrolled ?? 0,
    "Centre Students": item.totalStudents ?? "",
    "Total Teachers": item.totalTeachers ?? "",
    Programs: institutionPrograms(item),
    "Map URL": item.mapUrl || "",
  }));
}

export function exportFilenameFor(kind: InstitutionKind): string {
  const config = INSTITUTION_CONFIG[kind];
  const date = new Date().toISOString().split("T")[0];
  return `${config.exportFilename}_${date}.xlsx`;
}

// Input transforms shared with the web forms.
export const institutionInputTransforms = {
  leadingName: toPersonNameInput,
  phone: toMobileInput,
  digits: digitsOnly,
};
