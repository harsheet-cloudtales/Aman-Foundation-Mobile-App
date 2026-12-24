// Pure helpers for the Participants Master Registry, mirrored from
// aman_foundation/src/app/participants/page.js.

export const TIER_LABELS: Record<string, string> = {
  "Tier 1": "Tier 1 (Critical)",
  "Tier 2": "Tier 2 (Progressing)",
  "Tier 3": "Tier 3 (Stable)",
};

export const ALL_LOCATIONS = "All Locations";
export const ALL_DISTRICTS = "All Districts";
export const ALL_TIERS = "All Tiers";
export const ALL_PROGRAMS = "All Programs";
export const ALL_MIGRATED = "All";

export type MigratedFilter = "All" | "Not Migrated" | "Migrated";

export type ParticipantSortKey =
  | "name"
  | "district"
  | "location"
  | "tier"
  | "resilienceScore";

export interface ParticipantSort {
  key: ParticipantSortKey;
  dir: "asc" | "desc";
}

export interface ParticipantDirectoryItem {
  id: string;
  enrolmentId: string;
  name: string;
  photoUrl: string | null;
  district: string;
  location: string;
  householdSize: number;
  income: string;
  tier: string;
  programs: string[];
  resilienceScore: number | null;
  isMigrated: boolean;
}

export interface ParticipantListFilters {
  searchQuery: string;
  tierFilter: string;
  programFilter: string;
  locationFilter: string;
  districtFilter: string;
  migratedFilter: MigratedFilter;
}

export interface SelectOption {
  value: string;
  label: string;
}

const text = (value: unknown): string =>
  value === null || value === undefined ? "" : String(value);

export function mapBeneficiaryToDirectoryItem(
  raw: Record<string, any>,
): ParticipantDirectoryItem {
  // One program can have several enrolment rows (one per activity/component).
  // Dedupe by program id so the list shows each program only once.
  const programNames = [
    ...new Map(
      (Array.isArray(raw.livelihoodDetails) ? raw.livelihoodDetails : [])
        .filter(
          (detail: any) => detail?.program?.id || detail?.program?.name,
        )
        .map((detail: any) => [
          detail.program?.id || detail.program?.name,
          detail.program?.name,
        ]),
    ).values(),
  ].filter(Boolean) as string[];

  const schemeNames = (Array.isArray(raw.schemeEnrollments)
    ? raw.schemeEnrollments
    : []
  )
    .map((enrollment: any) => enrollment?.scheme?.name)
    .filter(Boolean) as string[];

  // District is its own field; location is village/block or, when missing,
  // the free-text address.
  const district = text(raw.district).trim() || "—";
  const locationParts = [raw.village, raw.block]
    .map((value) => text(value).trim())
    .filter(Boolean);
  const location =
    locationParts.join(", ") || text(raw.address).trim() || "—";

  return {
    id: text(raw.id),
    enrolmentId: text(raw.enrolmentId),
    name: text(raw.name),
    photoUrl: raw.photoUrl || null,
    district,
    location,
    householdSize: raw.householdSize || 4,
    income: text(raw.primaryIncomeType) || "—",
    tier: text(raw.tier),
    programs: programNames.length > 0 ? programNames : schemeNames,
    resilienceScore: raw.resilienceIndex ?? null,
    isMigrated: Boolean(raw.isMigrated),
  };
}

export function mapBeneficiaries(
  records: Record<string, unknown>[],
): ParticipantDirectoryItem[] {
  return records.map((record) =>
    mapBeneficiaryToDirectoryItem(record as Record<string, any>),
  );
}

export function filterParticipants(
  items: ParticipantDirectoryItem[],
  filters: ParticipantListFilters,
): ParticipantDirectoryItem[] {
  const query = filters.searchQuery.toLowerCase();
  const locationFilter = filters.locationFilter.toLowerCase();

  return items.filter((item) => {
    const matchesSearch =
      item.name.toLowerCase().includes(query) ||
      item.location.toLowerCase().includes(query) ||
      item.district.toLowerCase().includes(query) ||
      (Boolean(item.enrolmentId) &&
        item.enrolmentId.toLowerCase().includes(query)) ||
      (Boolean(item.id) && item.id.toLowerCase().includes(query));

    const matchesTier =
      filters.tierFilter === ALL_TIERS || item.tier === filters.tierFilter;

    const matchesProgram =
      filters.programFilter === ALL_PROGRAMS ||
      item.programs.includes(filters.programFilter);

    const matchesLocation =
      filters.locationFilter === ALL_LOCATIONS ||
      item.location.toLowerCase().includes(locationFilter) ||
      item.district.toLowerCase() === locationFilter;

    const matchesDistrict =
      filters.districtFilter === ALL_DISTRICTS ||
      item.district === filters.districtFilter;

    const matchesMigrated =
      filters.migratedFilter === ALL_MIGRATED ||
      (filters.migratedFilter === "Migrated" && item.isMigrated === true) ||
      (filters.migratedFilter === "Not Migrated" && !item.isMigrated);

    return (
      matchesSearch &&
      matchesTier &&
      matchesProgram &&
      matchesLocation &&
      matchesDistrict &&
      matchesMigrated
    );
  });
}

function sortValue(
  item: ParticipantDirectoryItem,
  key: ParticipantSortKey,
): string | number | null {
  if (key === "resilienceScore") return item.resilienceScore;
  if (key === "tier") return item.tier || "";
  if (key === "district") return item.district || "";
  if (key === "location") return item.location || "";
  return item.name || "";
}

export function sortParticipants(
  items: ParticipantDirectoryItem[],
  sort: ParticipantSort,
): ParticipantDirectoryItem[] {
  const direction = sort.dir === "asc" ? 1 : -1;
  return [...items].sort((left, right) => {
    const leftValue = sortValue(left, sort.key);
    const rightValue = sortValue(right, sort.key);

    if (leftValue === null || leftValue === undefined) return 1;
    if (rightValue === null || rightValue === undefined) return -1;

    if (typeof leftValue === "number" && typeof rightValue === "number") {
      return (leftValue - rightValue) * direction;
    }

    return (
      String(leftValue).localeCompare(String(rightValue), undefined, {
        numeric: true,
        sensitivity: "base",
      }) * direction
    );
  });
}

export function buildLocationOptions(
  items: ParticipantDirectoryItem[],
): SelectOption[] {
  const values = items
    .map((item) => (item.location || "").split(",")[0].trim())
    .filter((value) => value && value !== "—");
  const unique = [...new Set(values)].sort((a, b) => a.localeCompare(b));

  return [
    { value: ALL_LOCATIONS, label: ALL_LOCATIONS },
    ...unique.map((value) => ({ value, label: value })),
  ];
}

export function buildDistrictOptions(
  items: ParticipantDirectoryItem[],
): SelectOption[] {
  const values = items
    .map((item) => item.district)
    .filter((value) => value && value !== "—");
  const unique = [...new Set(values)].sort((a, b) => a.localeCompare(b));

  return [
    { value: ALL_DISTRICTS, label: ALL_DISTRICTS },
    ...unique.map((value) => ({ value, label: value })),
  ];
}

export function buildTierOptions(
  items: ParticipantDirectoryItem[],
): SelectOption[] {
  const values = [
    ...new Set(items.map((item) => item.tier).filter(Boolean)),
  ];
  const list =
    values.length > 0
      ? values.sort((a, b) => a.localeCompare(b))
      : Object.keys(TIER_LABELS);

  return [
    { value: ALL_TIERS, label: ALL_TIERS },
    ...list.map((tier) => ({
      value: tier,
      label: TIER_LABELS[tier] || tier,
    })),
  ];
}

export function buildProgramOptions(
  programs: { name?: string | null }[],
): SelectOption[] {
  const names = [
    ...new Set(
      programs
        .map((program) => text(program?.name).trim())
        .filter(Boolean),
    ),
  ];

  return [
    { value: ALL_PROGRAMS, label: ALL_PROGRAMS },
    ...names.map((name) => ({ value: name, label: name })),
  ];
}

export const MIGRATED_OPTIONS: SelectOption[] = [
  { value: ALL_MIGRATED, label: "All Status" },
  { value: "Not Migrated", label: "Not Migrated" },
  { value: "Migrated", label: "Migrated" },
];

export const SORT_OPTIONS: SelectOption[] = [
  { value: "name", label: "Participant" },
  { value: "district", label: "District" },
  { value: "location", label: "Location" },
  { value: "tier", label: "Tier" },
  { value: "resilienceScore", label: "KYR Index" },
];

export function countActiveFilters(filters: ParticipantListFilters): number {
  return [
    filters.searchQuery.trim() !== "",
    filters.locationFilter !== ALL_LOCATIONS,
    filters.districtFilter !== ALL_DISTRICTS,
    filters.tierFilter !== ALL_TIERS,
    filters.programFilter !== ALL_PROGRAMS,
    filters.migratedFilter !== ALL_MIGRATED,
  ].filter(Boolean).length;
}
