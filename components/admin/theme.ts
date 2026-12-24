// Admin Portal visual tokens matching the web app's light admin surfaces and
// the mobile app's existing light theme.
export const ADMIN = {
  bg: "#f6f8f9",
  card: "#ffffff",
  elevated: "#ffffff",
  input: "#ffffff",
  surface: "#f8fafc",
  surfaceMuted: "#f1f5f9",
  border: "#e2e8f0",
  borderStrong: "#dbe3ea",
  divider: "#eef2f6",
  text: "#0f172a",
  textSoft: "#334155",
  muted: "#64748b",
  dim: "#94a3b8",
  primary: "#006857",
  primaryDeep: "#005548",
  mint: "#047857",
  teal: "#0f766e",
  sky: "#0369a1",
  indigo: "#4f46e5",
  amber: "#b45309",
  rose: "#be123c",
  slate: "#64748b",
  overlay: "rgba(15,23,42,0.45)",
} as const;

export type PillTone = "emerald" | "rose" | "slate" | "sky" | "teal" | "amber" | "indigo";

export const PILL_TONES: Record<PillTone, { fg: string; bg: string; border: string }> = {
  emerald: { fg: ADMIN.mint, bg: "rgba(4,120,87,0.08)", border: "rgba(4,120,87,0.20)" },
  rose: { fg: ADMIN.rose, bg: "rgba(190,18,60,0.07)", border: "rgba(190,18,60,0.18)" },
  slate: { fg: ADMIN.textSoft, bg: ADMIN.surfaceMuted, border: ADMIN.border },
  sky: { fg: ADMIN.sky, bg: "rgba(3,105,161,0.07)", border: "rgba(3,105,161,0.18)" },
  teal: { fg: ADMIN.teal, bg: "rgba(15,118,110,0.07)", border: "rgba(15,118,110,0.18)" },
  amber: { fg: ADMIN.amber, bg: "rgba(180,83,9,0.07)", border: "rgba(180,83,9,0.18)" },
  indigo: { fg: ADMIN.indigo, bg: "rgba(79,70,229,0.07)", border: "rgba(79,70,229,0.18)" },
};
