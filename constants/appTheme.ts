// Shared Aman Foundation palette. Kept in one place so the shell and every
// screen use the same colours instead of re-defining a local `colors` object.

export const AppColors = {
  primary: "#006857",
  primaryContainer: "#00846e",
  primaryDark: "#005143",
  primaryFixed: "#7cf8da",
  onPrimaryFixed: "#00201a",
  secondaryContainer: "#fc820c",
  onSecondaryContainer: "#5e2c00",
  onPrimary: "#ffffff",
  surface: "#f8f9fa",
  surfaceContainerLowest: "#ffffff",
  surfaceContainerLow: "#f3f4f5",
  surfaceContainer: "#edeeef",
  surfaceContainerHigh: "#e7e8e9",
  surfaceContainerHighest: "#e1e3e4",
  onSurface: "#191c1d",
  onSurfaceVariant: "#3d4945",
  outline: "#bccac4",
  outlineVariant: "#e2e8f0",
  error: "#ba1a1a",
  errorContainer: "#fef2f2",
  rose: "#ef4444",
  amber: "#d97706",
  sky: "#0369a1",
  textMuted: "#64748b",
} as const;

export type NavTone =
  | "emerald"
  | "amber"
  | "sky"
  | "violet"
  | "rose"
  | "slate"
  | "teal"
  | "indigo";

export interface ToneStyle {
  bg: string;
  fg: string;
}

export const Tones: Record<NavTone, ToneStyle> = {
  emerald: { bg: "#d1fae5", fg: "#047857" },
  amber: { bg: "#ffedd5", fg: "#c2410c" },
  sky: { bg: "#dbeafe", fg: "#1d4ed8" },
  violet: { bg: "#ede9fe", fg: "#6d28d9" },
  rose: { bg: "#ffe4e6", fg: "#be123c" },
  slate: { bg: "#e2e8f0", fg: "#334155" },
  teal: { bg: "#ccfbf1", fg: "#0f766e" },
  indigo: { bg: "#e0e7ff", fg: "#4338ca" },
};

export const toneStyle = (tone?: NavTone | null): ToneStyle =>
  Tones[tone ?? "emerald"] ?? Tones.emerald;
