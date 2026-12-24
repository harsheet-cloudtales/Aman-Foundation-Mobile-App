import { api } from "@/lib/api";
import type { ApiEnvelope } from "./tasks";

export type HolidayType = "PUBLIC" | "RESTRICTED" | "OPTIONAL";

export interface Holiday {
  id: string;
  dateKey: string;
  name: string;
  description?: string | null;
  type: HolidayType | string;
  active?: boolean;
}

export interface HolidayPayload {
  dateKey: string;
  name: string;
  description?: string;
  type: string;
}

export const HOLIDAY_TYPE_LABELS: Record<string, string> = {
  PUBLIC: "Public Holiday",
  RESTRICTED: "Restricted Holiday",
  OPTIONAL: "Optional Holiday",
};

export const HOLIDAY_TYPE_OPTIONS = Object.entries(HOLIDAY_TYPE_LABELS).map(
  ([value, label]) => ({ value, label }),
);

export const holidaysApi = {
  list: (year: number) =>
    api.get<ApiEnvelope<Holiday[]>>(`/api/holidays?year=${encodeURIComponent(String(year))}`),
  create: (payload: HolidayPayload) => api.post<ApiEnvelope<Holiday>>("/api/holidays", payload),
  update: (id: string, payload: HolidayPayload) =>
    api.patch<ApiEnvelope<Holiday>>(`/api/holidays/${encodeURIComponent(id)}`, payload),
  remove: (id: string) =>
    api.del<ApiEnvelope<null>>(`/api/holidays/${encodeURIComponent(id)}`),
};
