import { formatDate, toIsoDateOnly } from "@/lib/format";
import { normalizeStateName } from "@/lib/indiaLocations";

export const PROFILE_PLACEHOLDER = "This section is coming in the next phase.";

export function detailText(value: unknown, fallback = "N/A"): string {
  if (value === null || value === undefined) return fallback;
  const text = String(value).trim();
  return text === "" ? fallback : text;
}

export function detailDate(value: unknown, fallback = "N/A"): string {
  if (!value) return fallback;
  const iso = toIsoDateOnly(value as string | Date);
  if (!iso) return fallback;
  const formatted = formatDate(iso);
  return formatted && formatted !== "—" ? formatted : fallback;
}

/** Same age calculation used by the web profile header. */
export function calculateAge(dateString?: string | null): string {
  if (!dateString) return "N/A";
  const birthday = new Date(dateString);
  if (Number.isNaN(birthday.getTime())) return "N/A";
  const ageDiff = Date.now() - birthday.getTime();
  const ageDate = new Date(ageDiff);
  return `${Math.abs(ageDate.getUTCFullYear() - 1970)} Years`;
}

export function getProfileAddress(beneficiary: Record<string, any>): string {
  return (
    beneficiary.address ||
    [
      beneficiary.village,
      beneficiary.block,
      beneficiary.district,
      normalizeStateName(beneficiary.state),
    ]
      .filter(Boolean)
      .join(", ") ||
    "Not provided"
  );
}

export function getProfileLocationLabel(beneficiary: Record<string, any>): string {
  return (
    beneficiary.village ||
    beneficiary.block ||
    beneficiary.district ||
    beneficiary.state ||
    beneficiary.address ||
    ""
  );
}

export function getProfileDescription(beneficiary: Record<string, any>): string {
  const programCount =
    beneficiary.livelihoodDetails?.length ||
    beneficiary.schemeEnrollments?.length ||
    0;
  const locationLabel = getProfileLocationLabel(beneficiary);
  const locationSuffix = locationLabel ? ` from ${locationLabel}` : "";

  if (programCount > 0) {
    return `Rural development and livelihood participant${locationSuffix}. Enrolled in ${programCount} micro-development program${programCount === 1 ? "" : "s"}.`;
  }
  return `Rural development and livelihood participant${locationSuffix}, registered in the livelihood master registry.`;
}

export function getProfileAnnualIncome(
  beneficiary: Record<string, any>,
): number | null {
  if (beneficiary.monthlyIncome !== null && beneficiary.monthlyIncome !== undefined) {
    return Number(beneficiary.monthlyIncome) * 12;
  }
  return beneficiary.annualIncome ?? null;
}
