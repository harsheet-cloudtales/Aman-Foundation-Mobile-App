// Shared constants and helpers for the Fellow Observations pages.
// Mirrors aman_foundation/src/data/pmReflectionConstants.js,
// fellowPerformanceConstants.js and the two fellow-observations pages.

import { toIsoDateOnly } from "./format";

export const PM_REFLECTION_PAGE = "fellow-observations-pm-reflection";
export const FELLOW_PERFORMANCE_PAGE = "fellow-observations-fellow-performance";

// ---------------------------------------------------------------------------
// PM Reflection
// ---------------------------------------------------------------------------

export const COMPETENCY_CATEGORIES = [
  { key: "C", label: "Connect", prefix: "C" },
  { key: "E", label: "Envision", prefix: "E" },
  { key: "P", label: "Plan", prefix: "P" },
  { key: "X", label: "Execute", prefix: "X" },
  { key: "R", label: "Reflect", prefix: "R" },
] as const;

export const CATEGORY_COUNT = 5;

export const COMPETENCY_KEYS = COMPETENCY_CATEGORIES.flatMap((category) =>
  Array.from({ length: CATEGORY_COUNT }, (_, index) => `${category.prefix}${index + 1}`),
);

export const LEVELS = ["Novice", "Beginner", "Proficient", "Advanced"] as const;
export type CompetencyLevel = (typeof LEVELS)[number];

export const LEVEL_ABBR: Record<string, string> = {
  Novice: "N",
  Beginner: "B",
  Proficient: "P",
  Advanced: "A",
};

const LEVEL_PALETTE: Record<string, { bg: string; fg: string }> = {
  Novice: { bg: "#fee2e2", fg: "#b91c1c" },
  Beginner: { bg: "#fef3c7", fg: "#b45309" },
  Proficient: { bg: "#d1fae5", fg: "#047857" },
  Advanced: { bg: "#dbeafe", fg: "#1d4ed8" },
};

export function levelStyle(level?: string | null): { bg: string; fg: string } {
  if (!level) return { bg: "#edeeef", fg: "#3d4945" };
  return LEVEL_PALETTE[level] || { bg: "#edeeef", fg: "#3d4945" };
}

export const MATRIX_CELLS = [
  { key: "HS_HW", label: "High Support, High Willingness" },
  { key: "HS_LW", label: "High Support, Low Willingness" },
  { key: "LS_HW", label: "Low Support, High Willingness" },
  { key: "LS_LW", label: "Low Support, Low Willingness" },
] as const;

export const MATRIX_COLORS = [
  { hex: "#4ade80", label: "Green" },
  { hex: "#facc15", label: "Yellow" },
  { hex: "#fb923c", label: "Orange" },
  { hex: "#f87171", label: "Red" },
  { hex: "#60a5fa", label: "Blue" },
] as const;

export const DEFAULT_MATRIX_COLOR = "#d1d5db";

export const MATRIX_HEADERS = MATRIX_CELLS.map((cell) => ({
  key: cell.key,
  label: cell.key.replace("_", "/"),
  full: cell.label,
}));

export function matrixColorName(hex?: string | null): string {
  if (!hex) return "Gray";
  const match = MATRIX_COLORS.find(
    (color) => color.hex.toLowerCase() === String(hex).toLowerCase(),
  );
  return match ? match.label : "Gray";
}

export function getDefaultResponses(): Record<string, string> {
  const result: Record<string, string> = {};
  for (const key of COMPETENCY_KEYS) result[key] = "";
  return result;
}

export function getDefaultMatrix(): Record<string, string> {
  const result: Record<string, string> = {};
  for (const cell of MATRIX_CELLS) result[cell.key] = DEFAULT_MATRIX_COLOR;
  return result;
}

// ---------------------------------------------------------------------------
// Fellow Performance
// ---------------------------------------------------------------------------

export const SUBJECT_OPTIONS = [
  "English",
  "Assamese",
  "Mathematics",
  "Reading Fluency",
  "Other",
] as const;

export const RATING_OPTIONS = [1, 2, 3, 4] as const;

export const DEFAULT_RATING_FIELDS = [
  { key: "lessonPlan", label: "Lesson Plan" },
  { key: "culture", label: "Culture" },
  { key: "lessonFlow", label: "Lesson Flow" },
  { key: "content", label: "Content" },
  { key: "communityEngagement", label: "Community Engagement" },
];

export const LEGACY_RATING_KEYS = DEFAULT_RATING_FIELDS.map((field) => field.key);

export function computeOverallScore(
  values: Record<string, string | number | null | undefined> | null | undefined,
  categories: { key: string }[] = DEFAULT_RATING_FIELDS,
): number {
  const numbers = (categories || [])
    .map((field) => values?.[field.key])
    .filter((value) => value !== "" && value !== null && value !== undefined)
    .map((value) => Number(value))
    .filter((value) => !Number.isNaN(value));
  if (!numbers.length) return 0;
  const average = numbers.reduce((sum, value) => sum + value, 0) / numbers.length;
  return Math.round(average * 100) / 100;
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ObservationAuthor {
  id?: string;
  name?: string | null;
  email?: string | null;
}

export interface PmReflection {
  id: string;
  fellowId?: string;
  date?: string | null;
  responses?: Record<string, string> | null;
  matrix?: Record<string, string> | null;
  notes?: string | null;
  author?: ObservationAuthor | null;
  [key: string]: unknown;
}

export interface PmReflectionRow {
  id: string;
  name: string;
  latestReflection?: PmReflection | null;
}

export interface FellowOption {
  id: string;
  name: string;
  email?: string | null;
  [key: string]: unknown;
}

export interface RatingCategory {
  id: string;
  key: string;
  label: string;
  order?: number;
  active?: boolean;
}

export interface FellowPerformance {
  id: string;
  fellowId?: string;
  date?: string | null;
  classGroup?: string | null;
  subject?: string | null;
  ratings?: Record<string, number | string> | null;
  overallScore?: number | null;
  strength?: string | null;
  aod?: string | null;
  trend?: string | null;
  fellow?: { id?: string; name?: string | null } | null;
  author?: { id?: string; name?: string | null } | null;
  [key: string]: unknown;
}

export interface PmReflectionPayload {
  date: string;
  responses: Record<string, string>;
  matrix: Record<string, string>;
  notes: string;
}

export interface FellowPerformancePayload {
  fellowId: string;
  date: string;
  classGroup: string;
  subject: string;
  ratings: Record<string, number>;
  strength: string;
  aod: string;
  trend: string;
}

/** Stable YYYY-MM-DD key for API date fields and date-only filters. */
export function observationDateKey(value?: string | number | Date | null): string {
  return toIsoDateOnly(value ?? null);
}
