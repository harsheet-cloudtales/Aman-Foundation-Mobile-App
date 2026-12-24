// LDJC constants and helpers mirrored from the web app's
// `src/data/ldjcConstants.js` so both platforms use identical questions,
// phases, statuses and response merging.

export const LDJC_TITLE_CATEGORIES: Record<string, { label: string; count: number }> = {
  C: { label: "Connect", count: 5 },
  E: { label: "Envision", count: 5 },
  P: { label: "Plan", count: 5 },
  X: { label: "Execute", count: 5 },
  R: { label: "Reflect", count: 5 },
};

export const LDJC_LEVELS = ["Novice", "Beginner", "Proficient", "Advanced"];

export const LDJC_RATING_OPTIONS = [
  "Additional Support Required",
  "Some progress meet but additional support required",
  "Expected progress made",
  "Significant progress made",
];

export const LDJC_SECTIONS: Record<string, string> = {
  leadingClassroom: "Leading the classroom",
  leadingMyself: "Leading myself",
  visitingHomes: "Visiting Homes and Communities",
  schoolDevelopment: "School Development",
  y2Fellow: "(Only for Y2 Fellows)\na. Change Projects\nb. Post-Fellowship Clarity",
};

export type LdjcSectionType = "text" | "titles" | "rating";

export interface LdjcQuestionSection {
  key: string;
  type: LdjcSectionType;
}

export interface LdjcQuestion {
  id: string;
  label: string;
  isManagerOnly?: boolean;
  sections: LdjcQuestionSection[];
}

const STANDARD_SECTIONS: LdjcQuestionSection[] = [
  { key: "leadingClassroom", type: "text" },
  { key: "leadingMyself", type: "titles" },
  { key: "visitingHomes", type: "text" },
  { key: "schoolDevelopment", type: "text" },
];

const TEXT_SECTIONS: LdjcQuestionSection[] = [
  { key: "leadingClassroom", type: "text" },
  { key: "leadingMyself", type: "text" },
  { key: "visitingHomes", type: "text" },
  { key: "schoolDevelopment", type: "text" },
];

const RATING_SECTIONS: LdjcQuestionSection[] = [
  { key: "leadingClassroom", type: "rating" },
  { key: "leadingMyself", type: "rating" },
  { key: "visitingHomes", type: "rating" },
  { key: "schoolDevelopment", type: "rating" },
];

export const LDJC_QUESTIONS: LdjcQuestion[] = [
  {
    id: "Q1",
    label: "Q1. Where am I starting the year?",
    sections: STANDARD_SECTIONS,
  },
  {
    id: "Q2",
    label: "Q2. What is my Mid Year target?",
    sections: STANDARD_SECTIONS,
  },
  {
    id: "Q3",
    label: "Q3. How do I intend to work towards the goal?",
    sections: TEXT_SECTIONS,
  },
  {
    id: "Q4",
    label: "Q4. Self Reflection progress made my MidLine",
    sections: STANDARD_SECTIONS,
  },
  {
    id: "Q5",
    label: "Q5. Self Rating",
    sections: RATING_SECTIONS,
  },
  {
    id: "Q6",
    label: "Q6. Manager Reflection",
    isManagerOnly: true,
    sections: STANDARD_SECTIONS,
  },
  {
    id: "Q7",
    label: "Q7. Manager Rating",
    isManagerOnly: true,
    sections: RATING_SECTIONS,
  },
  {
    id: "Q8",
    label: "Q8. What will be my end of the year target?",
    sections: STANDARD_SECTIONS,
  },
  {
    id: "Q9",
    label: "Q9. How do I intend to work towards the goal?",
    sections: TEXT_SECTIONS,
  },
  {
    id: "Q10",
    label: "Q10. Self Reflection Progress made by endline",
    sections: STANDARD_SECTIONS,
  },
  {
    id: "Q11",
    label: "Q11. Self Rating",
    sections: RATING_SECTIONS,
  },
  {
    id: "Q12",
    label: "Q12. Manager Reflection",
    isManagerOnly: true,
    sections: STANDARD_SECTIONS,
  },
  {
    id: "Q13",
    label: "Q13. Manager Rating",
    isManagerOnly: true,
    sections: RATING_SECTIONS,
  },
];

export function getDefaultLdjcResponses(): Record<string, Record<string, any>> {
  const obj: Record<string, Record<string, any>> = {};
  for (const q of LDJC_QUESTIONS) {
    obj[q.id] = {};
    for (const s of q.sections) {
      if (s.type === "titles") {
        obj[q.id][s.key] = [];
      } else {
        obj[q.id][s.key] = "";
      }
    }
    obj[q.id].y2Fellow = "";
  }
  return obj;
}

/** Questions the fellow owns vs questions only the reporting manager owns. */
export const LDJC_MANAGER_QUESTION_IDS = LDJC_QUESTIONS.filter(
  (q) => q.isManagerOnly === true,
).map((q) => q.id);

export const LDJC_FELLOW_QUESTION_IDS = LDJC_QUESTIONS.filter(
  (q) => q.isManagerOnly !== true,
).map((q) => q.id);

export const LDJC_STATUS = {
  DRAFT: "DRAFT",
  SUBMITTED: "SUBMITTED",
  REVIEWED: "REVIEWED",
  PARTIALLY_LOCKED: "PARTIALLY_LOCKED",
  LOCKED: "LOCKED",
} as const;

export type LdjcStatus = (typeof LDJC_STATUS)[keyof typeof LDJC_STATUS];

export const LDJC_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  REVIEWED: "Reviewed",
  PARTIALLY_LOCKED: "Partially Locked",
  LOCKED: "Locked",
};

export const LDJC_PHASE = {
  MID_YEAR: "MID_YEAR",
  END_YEAR: "END_YEAR",
} as const;

export type LdjcPhase = (typeof LDJC_PHASE)[keyof typeof LDJC_PHASE];

export const LDJC_PHASE_LABELS: Record<string, string> = {
  MID_YEAR: "Mid-Year",
  END_YEAR: "End-of-Year",
};

export const LDJC_MID_YEAR_QUESTION_IDS = ["Q1", "Q2", "Q3", "Q4", "Q5", "Q6", "Q7"];

export const LDJC_END_YEAR_QUESTION_IDS = ["Q8", "Q9", "Q10", "Q11", "Q12", "Q13"];

export function getLdjcQuestionPhase(questionId: string): LdjcPhase {
  return LDJC_MID_YEAR_QUESTION_IDS.includes(questionId)
    ? LDJC_PHASE.MID_YEAR
    : LDJC_PHASE.END_YEAR;
}

export function getLdjcPhaseQuestionIds(phase: string): string[] {
  return phase === LDJC_PHASE.MID_YEAR
    ? LDJC_MID_YEAR_QUESTION_IDS
    : LDJC_END_YEAR_QUESTION_IDS;
}

/**
 * Copies only the allowed question blocks from `incoming` over `existing`.
 * Used so a fellow save can never overwrite manager answers and a manager
 * review can never overwrite fellow answers.
 */
export function mergeLdjcResponses(
  existing: unknown,
  incoming: unknown,
  questionIds: string[],
): Record<string, any> {
  const base =
    existing && typeof existing === "object" && !Array.isArray(existing)
      ? { ...(existing as Record<string, any>) }
      : {};
  const source =
    incoming && typeof incoming === "object" && !Array.isArray(incoming)
      ? (incoming as Record<string, any>)
      : {};

  for (const id of questionIds) {
    if (source[id] === undefined) continue;
    base[id] = source[id];
  }
  return base;
}
