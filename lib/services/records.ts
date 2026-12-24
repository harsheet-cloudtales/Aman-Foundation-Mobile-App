import { api } from "@/lib/api";
import type { ApiEnvelope } from "./tasks";

/** Thin wrapper for the remaining CRM/education/livelihood record endpoints. */
export const recordsApi = {
  list: <T = Record<string, unknown>>(endpoint: string) => api.get<ApiEnvelope<T[]>>(endpoint),
  get: <T = Record<string, unknown>>(endpoint: string) => api.get<ApiEnvelope<T>>(endpoint),
  create: <T = Record<string, unknown>>(endpoint: string, payload: unknown) =>
    api.post<ApiEnvelope<T>>(endpoint, payload),
  update: <T = Record<string, unknown>>(endpoint: string, payload: unknown) =>
    api.patch<ApiEnvelope<T>>(endpoint, payload),
  remove: <T = Record<string, unknown>>(endpoint: string) => api.del<ApiEnvelope<T>>(endpoint),
};
