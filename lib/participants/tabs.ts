// Mirrors aman_foundation/src/lib/beneficiaryTabs.js so the profile section
// selector uses the same labels and ?tab slugs as the web app.

export interface ParticipantTab {
  label: string;
  slug: string;
}

export const BENEFICIARY_TABS: ParticipantTab[] = [
  { label: "Program History", slug: "program-history" },
  { label: "Family Directory", slug: "family-directory" },
  { label: "ID Proofs & Bank Details", slug: "id-proofs-bank-details" },
  { label: "Impact Summary", slug: "impact-summary" },
  { label: "Income Tracking", slug: "income-tracking" },
  { label: "KYR Form", slug: "kyr-form" },
  { label: "Adaptive Capacity", slug: "adaptive-capacity" },
  { label: "Absorptive Capacity", slug: "absorptive-capacity" },
  { label: "Transformative Capacity", slug: "transformative-capacity" },
  { label: "Vulnerability", slug: "vulnerability" },
  { label: "Solution Board & Planning", slug: "solution-board-planning" },
  { label: "Migration History", slug: "migration-history" },
];

export const DEFAULT_BENEFICIARY_TAB = "Program History";

export function labelFromSlug(slug?: string | null): string | null {
  if (!slug) return null;
  const tab = BENEFICIARY_TABS.find((entry) => entry.slug === slug);
  return tab ? tab.label : null;
}

export function slugFromLabel(label?: string | null): string | null {
  if (!label) return null;
  const tab = BENEFICIARY_TABS.find((entry) => entry.label === label);
  return tab ? tab.slug : null;
}
