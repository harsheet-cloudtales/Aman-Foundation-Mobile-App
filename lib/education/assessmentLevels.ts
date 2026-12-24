// Mirrors aman_foundation/src/lib/assessmentLevels.js
// Pure helpers for turning raw assessment responses into readable learning levels.

import { deriveSession } from "./assessmentOptions";

export const PASS_RATIO = 0.7;
export const UNQUALIFIED_KEY = "__UNQUALIFIED";
export const UNQUALIFIED_LEVEL = "Below Emergent";

const LEVEL_FIXUPS: Record<string, string> = {
  words: "Words",
  word: "Word",
  letter: "Letter",
  letters: "Letters",
  beginner: "Beginner",
  "paragraph (std 1 level text)": "Std 1 Level Text",
  "paragraph (std 2 level text)": "Std 2 Level Text",
  "number recognition (1-9)": "Number Recognition (1-9)",
  "number recognition (11-99)": "Number Recognition (11-99)",
  subtraction: "Subtraction",
  division: "Division",
  absent: "Absent",
  unknown: "Unknown",
};

export function displayLevel(raw: unknown): string {
  const key = String(raw || "").trim();
  if (!key) return key;
  const fixed = LEVEL_FIXUPS[key.toLowerCase()];
  if (fixed) return fixed;
  return key.charAt(0).toUpperCase() + key.slice(1);
}

function round(value: number | null | undefined, digits = 1): number | null {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function categoryIdOf(response: any): string | null {
  return response?.flnQuestion?.categoryId || response?.flnQuestion?.category?.id || null;
}

export function resolveFlnLevel(flnResponses: any[] | undefined, categories: any[] | undefined) {
  if (!flnResponses?.length || !categories?.length) return null;

  const perCategoryScore: Record<string, number> = {};
  for (const response of flnResponses) {
    const categoryId = categoryIdOf(response);
    if (!categoryId) continue;
    perCategoryScore[categoryId] =
      (perCategoryScore[categoryId] || 0) + (Number(response.score) || 0);
  }

  let resolved: any = null;
  for (const category of categories) {
    const maxMarks = (category.questions || []).reduce(
      (sum: number, question: any) => sum + (question.marks || 0),
      0,
    );
    if (maxMarks <= 0) continue;
    const scored = perCategoryScore[category.id] || 0;
    if (scored / maxMarks >= PASS_RATIO) {
      resolved = category;
    }
  }
  return resolved;
}

export function totalFlnMarks(categories: any[] | undefined): number {
  return (categories || []).reduce(
    (total: number, category: any) =>
      total +
      (category.questions || []).reduce(
        (sum: number, question: any) => sum + (question.marks || 0),
        0,
      ),
    0,
  );
}

export function summarizeFormLevels(form: any, flnCategories: any[] | undefined) {
  const subjectResponses = (form?.subjectResponses || []).filter(
    (response: any) => response?.selectedOption,
  );
  const flnResponses = form?.flnResponses || [];
  const hasFln = flnResponses.length > 0;
  const hasCategories = Array.isArray(flnCategories) && flnCategories.length > 0;
  const maxMarks = totalFlnMarks(flnCategories);
  const scored = flnResponses.reduce(
    (sum: number, response: any) => sum + (Number(response.score) || 0),
    0,
  );
  const category =
    hasFln && hasCategories ? resolveFlnLevel(flnResponses, flnCategories) : null;

  return {
    subjects: subjectResponses.map((response: any) => ({
      id: response.subjectTemplateId,
      name: response.subjectTemplate?.name || "",
      option: response.selectedOption,
      order: response.subjectTemplate?.order ?? 0,
    })),
    rfLevel: hasFln && hasCategories ? category?.name || UNQUALIFIED_LEVEL : null,
    rfLevelKey: hasFln && hasCategories ? category?.id || UNQUALIFIED_KEY : null,
    rfLevelOrder: hasFln && hasCategories ? category?.order ?? -1 : null,
    rfScore: hasFln ? round(scored) : null,
    rfMax: maxMarks,
    rfPercent: hasFln && maxMarks > 0 ? round((scored / maxMarks) * 100) : null,
  };
}

export function buildLevelSnapshot({
  forms = [],
  subjectTemplates = [],
  flnCategories = [],
  session,
}: {
  forms?: any[];
  subjectTemplates?: any[];
  flnCategories?: any[];
  session?: string | null;
} = {}) {
  const withSession = (forms || []).filter(
    (form) => form?.date && (!session || deriveSession(form.date) === session),
  );
  const sorted = [...withSession].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
  );

  const hasResponse = (form: any, templateId: string) =>
    (form?.subjectResponses || []).some(
      (response: any) =>
        response.subjectTemplateId === templateId && response.selectedOption,
    );

  const subjects = (subjectTemplates || [])
    .filter(
      (template) =>
        template &&
        (!template.archived || sorted.some((form) => hasResponse(form, template.id))),
    )
    .map((template) => {
      const form = sorted.find((candidate) => hasResponse(candidate, template.id));
      const response = form?.subjectResponses?.find(
        (candidate: any) => candidate.subjectTemplateId === template.id,
      );
      return {
        id: template.id,
        name: template.name,
        order: template.order ?? 0,
        option: response?.selectedOption || null,
        phase: form?.assessmentType || null,
        date: form?.date || null,
      };
    })
    .sort(
      (a, b) =>
        a.order - b.order || String(a.name).localeCompare(String(b.name)),
    );

  const rfForm = sorted.find((form) => (form.flnResponses || []).length > 0);
  const rf = rfForm ? summarizeFormLevels(rfForm, flnCategories) : null;

  return {
    subjects,
    readingFluency: rf
      ? {
          level: rf.rfLevel,
          score: rf.rfScore,
          max: rf.rfMax,
          percent: rf.rfPercent,
          phase: rfForm?.assessmentType || null,
          date: rfForm?.date || null,
        }
      : null,
  };
}
