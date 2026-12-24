// Fellow profile tabs, mirrored from aman_foundation/src/lib/fellowTabs.js.

export const FELLOW_TABS = [
  { label: "Personal Details", slug: "personal-details", icon: "badge" },
  { label: "Monthly Planner", slug: "monthly-planner", icon: "calendar_month" },
  { label: "Assignments", slug: "assignments", icon: "assignment_ind" },
  { label: "LDJC", slug: "ldjc", icon: "flag" },
  {
    label: "Observational Debrief Conversation",
    slug: "observational-debrief",
    icon: "rate_review",
  },
  { label: "Engagement Survey", slug: "engagement-survey", icon: "fact_check" },
  {
    label: "Post Fellowship Survey",
    slug: "post-fellowship-survey",
    icon: "travel_explore",
  },
  {
    label: "Individual Feedback Tracking",
    slug: "individual-feedback",
    icon: "forum",
  },
];

export const DEFAULT_TAB_SLUG = "personal-details";

export const LEAVE_DETAILS_TAB = {
  label: "Leave Details",
  slug: "leave-details",
  icon: "beach_access",
};

export const FELLOW_DETAIL_TABS = [...FELLOW_TABS, LEAVE_DETAILS_TAB];

export function labelFromSlug(slug?: string | null): string | null {
  if (!slug) return null;
  const tab = FELLOW_TABS.find((t) => t.slug === slug);
  return tab ? tab.label : null;
}

export function labelFromDetailSlug(slug?: string | null): string | null {
  if (!slug) return null;
  const tab = FELLOW_DETAIL_TABS.find((t) => t.slug === slug);
  return tab ? tab.label : null;
}

export function slugFromLabel(label?: string | null): string | null {
  if (!label) return null;
  const tab = FELLOW_TABS.find((t) => t.label === label);
  return tab ? tab.slug : null;
}
