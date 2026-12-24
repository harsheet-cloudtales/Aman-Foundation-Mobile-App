import { api } from "@/lib/api";

export interface ApiEnvelope<T> {
  success?: boolean;
  data?: T;
  error?: string;
}

export interface LivelihoodProgramSummary {
  id: string;
  name: string;
  category?: string | null;
  [key: string]: unknown;
}

/**
 * Beneficiary / participant endpoints shared with the web app.
 * All paths use the same payloads and response envelopes as the web pages.
 */
export const participantsApi = {
  list: () => api.get<ApiEnvelope<Record<string, unknown>[]>>("/api/beneficiaries"),

  detail: (id: string) =>
    api.get<ApiEnvelope<Record<string, any>>>(
      `/api/beneficiaries/${encodeURIComponent(id)}`,
    ),

  update: (id: string, payload: unknown) =>
    api.patch<ApiEnvelope<Record<string, any>>>(
      `/api/beneficiaries/${encodeURIComponent(id)}`,
      payload,
    ),

  remove: (id: string) =>
    api.del<ApiEnvelope<unknown>>(
      `/api/beneficiaries/${encodeURIComponent(id)}`,
    ),

  uploadPhoto: (id: string, formData: FormData) =>
    api.upload<ApiEnvelope<{ photoUrl?: string | null }>>(
      `/api/beneficiaries/${encodeURIComponent(id)}/photo`,
      formData,
    ),

  programs: () =>
    api.get<ApiEnvelope<{ programs?: LivelihoodProgramSummary[] }>>(
      "/api/livelihood/programs",
    ),

  villages: () =>
    api.get<ApiEnvelope<string[]>>("/api/village-assessments/villages"),

  income: (id: string) =>
    api.get<ApiEnvelope<Record<string, any>[]>>(
      `/api/beneficiaries/${encodeURIComponent(id)}/income`,
    ),

  resilienceSurveys: (id: string) =>
    api.get<ApiEnvelope<Record<string, any>[]>>(
      `/api/beneficiaries/${encodeURIComponent(id)}/resilience-surveys`,
    ),

  adaptiveSurveys: (id: string) =>
    api.get<ApiEnvelope<Record<string, any>[]>>(
      `/api/beneficiaries/${encodeURIComponent(id)}/adaptive-surveys`,
    ),

  absorptiveSurveys: (id: string) =>
    api.get<ApiEnvelope<Record<string, any>[]>>(
      `/api/beneficiaries/${encodeURIComponent(id)}/absorptive-surveys`,
    ),

  transformativeSurveys: (id: string) =>
    api.get<ApiEnvelope<Record<string, any>[]>>(
      `/api/beneficiaries/${encodeURIComponent(id)}/transformative-surveys`,
    ),

  vulnerabilitySurveys: (id: string) =>
    api.get<ApiEnvelope<Record<string, any>[]>>(
      `/api/beneficiaries/${encodeURIComponent(id)}/vulnerability-surveys`,
    ),

  solutionPlans: (id: string) =>
    api.get<ApiEnvelope<Record<string, any>[]>>(
      `/api/beneficiaries/${encodeURIComponent(id)}/solution-plans`,
    ),
};
