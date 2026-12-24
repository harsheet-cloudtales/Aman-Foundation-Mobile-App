// API wiring for PM Reflection and Fellow Performance.
// Uses the existing aman_foundation routes through the shared API client.

import { api } from "@/lib/api";
import type {
  FellowOption,
  FellowPerformance,
  FellowPerformancePayload,
  PmReflection,
  PmReflectionPayload,
  PmReflectionRow,
  RatingCategory,
} from "@/lib/observations";

export interface ObservationEnvelope<T> {
  success: boolean;
  data: T;
  categories?: RatingCategory[];
  message?: string;
  error?: string;
}

export const observationsApi = {
  // PM Reflection -----------------------------------------------------------
  listPmReflections: () =>
    api.get<ObservationEnvelope<PmReflectionRow[]>>("/api/pm-reflections"),

  listPmReflectionHistory: (fellowId: string) =>
    api.get<ObservationEnvelope<PmReflection[]>>(
      `/api/fellows/${encodeURIComponent(fellowId)}/pm-reflections`,
    ),

  createPmReflection: (fellowId: string, payload: PmReflectionPayload) =>
    api.post<ObservationEnvelope<PmReflection>>(
      `/api/fellows/${encodeURIComponent(fellowId)}/pm-reflections`,
      payload,
    ),

  updatePmReflection: (
    fellowId: string,
    reflectionId: string,
    payload: PmReflectionPayload,
  ) =>
    api.patch<ObservationEnvelope<PmReflection>>(
      `/api/fellows/${encodeURIComponent(fellowId)}/pm-reflections/${encodeURIComponent(reflectionId)}`,
      payload,
    ),

  deletePmReflection: (fellowId: string, reflectionId: string) =>
    api.del<ObservationEnvelope<unknown>>(
      `/api/fellows/${encodeURIComponent(fellowId)}/pm-reflections/${encodeURIComponent(reflectionId)}`,
    ),

  // Fellow Performance ------------------------------------------------------
  listFellowPerformances: () =>
    api.get<ObservationEnvelope<FellowPerformance[]>>("/api/fellow-performances"),

  listFellows: () => api.get<ObservationEnvelope<FellowOption[]>>("/api/fellows"),

  createFellowPerformance: (payload: FellowPerformancePayload) =>
    api.post<ObservationEnvelope<FellowPerformance>>("/api/fellow-performances", payload),

  updateFellowPerformance: (id: string, payload: FellowPerformancePayload) =>
    api.patch<ObservationEnvelope<FellowPerformance>>(
      `/api/fellow-performances/${encodeURIComponent(id)}`,
      payload,
    ),

  deleteFellowPerformance: (id: string) =>
    api.del<ObservationEnvelope<unknown>>(
      `/api/fellow-performances/${encodeURIComponent(id)}`,
    ),

  // Rating categories -------------------------------------------------------
  addRatingCategory: (label: string) =>
    api.post<ObservationEnvelope<RatingCategory>>(
      "/api/fellow-performance-rating-categories",
      { label },
    ),

  deleteRatingCategory: (id: string) =>
    api.del<ObservationEnvelope<unknown>>(
      `/api/fellow-performance-rating-categories/${encodeURIComponent(id)}`,
    ),
};
