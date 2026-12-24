import { api } from "@/lib/api";
import type { ApiEnvelope } from "./participants";

export interface VillageAssessmentRecord {
  id: string;
  villageName: string;
  villageKey?: string;
  locationDetails?: string;
  visitDate?: string | null;
  surveyDate?: string | null;
  surveyorName?: string | null;
  partnerOrg?: string | null;
  [key: string]: any;
}

export const villageAssessmentsApi = {
  list: () =>
    api.get<ApiEnvelope<VillageAssessmentRecord[]>>("/api/village-assessments"),

  get: (id: string) =>
    api.get<ApiEnvelope<VillageAssessmentRecord>>(
      `/api/village-assessments/${encodeURIComponent(id)}`,
    ),

  create: (payload: unknown) =>
    api.post<ApiEnvelope<VillageAssessmentRecord>>(
      "/api/village-assessments",
      payload,
    ),

  update: (id: string, payload: unknown) =>
    api.patch<ApiEnvelope<VillageAssessmentRecord>>(
      `/api/village-assessments/${encodeURIComponent(id)}`,
      payload,
    ),

  remove: (id: string) =>
    api.del<ApiEnvelope<unknown>>(
      `/api/village-assessments/${encodeURIComponent(id)}`,
    ),
};
