import { api, getApiBaseUrl } from "@/lib/api";

export type LivelihoodCategory = "FARM" | "NON_FARM" | "MIXED";

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  error?: string;
  message?: string;
  meta?: { summary?: ActivitySummary };
}

export interface LivelihoodField {
  name: string;
  label: string;
  type: "text" | "number" | "select" | "textarea";
  step?: string;
  unit?: string;
  options?: string[];
}

export interface LivelihoodColumn {
  key: string;
  label: string;
  type: "text" | "number" | "currency" | "badge";
  unit?: string;
}

export interface LivelihoodKpi {
  key: string;
  label: string;
  aggregate: "sum" | "avg";
  format?: "" | "currency" | "percent";
  unit?: string;
  icon?: string;
}

export interface LivelihoodType {
  id: string;
  key: string;
  category: "FARM" | "NON_FARM";
  label: string;
  icon?: string | null;
  description?: string | null;
  programTargetUnit?: string | null;
  fields: LivelihoodField[];
  eventTypes: string[];
  tableColumns: LivelihoodColumn[];
  kpiCards: LivelihoodKpi[];
  active: boolean;
  order?: number;
}

export type LivelihoodTypeInput = Omit<LivelihoodType, "id" | "key" | "active" | "order">;

export interface ProgramComponent {
  id?: string;
  typeKey: string;
  target?: number | string | null;
  order?: number;
}

export interface ActivityEvent {
  id: string;
  livelihoodId: string;
  eventType: string;
  eventDate: string;
  quantity?: number | string | null;
  notes?: string | null;
  recordedBy?: string | null;
  photoUrl?: string | null;
  createdAt?: string;
}

export interface Assignment {
  id: string;
  typeKey?: string | null;
  attributes?: Record<string, unknown> | null;
  notes?: string | null;
  enrolledAt?: string | null;
  beneficiary?: {
    id: string;
    name?: string | null;
    enrolmentId?: string | null;
    address?: string | null;
    mobNumber?: string | null;
    tier?: string | null;
  } | null;
  events?: ActivityEvent[];
}

export interface ProgramManagerLink {
  id: string;
  userId: string;
  user?: {
    id: string;
    name?: string | null;
    email?: string | null;
    role?: { name?: string | null; displayName?: string | null } | null;
  } | null;
}

export interface FellowLink {
  id: string;
  fellowId: string;
  fellow?: { id: string; name?: string | null; email?: string | null; phone?: string | null } | null;
}

export interface LivelihoodProgram {
  id: string;
  name: string;
  description?: string | null;
  category: LivelihoodCategory;
  type?: string | null;
  status?: string | null;
  totalTarget?: number | null;
  components?: ProgramComponent[];
  _count?: { assignments?: number };
  assignments?: Assignment[];
  programManagers?: ProgramManagerLink[];
  fellows?: FellowLink[];
  createdAt?: string;
}

export interface BeneficiaryOption {
  id: string;
  name?: string | null;
  enrolmentId?: string | null;
  address?: string | null;
}

export interface StaffOption {
  id: string;
  name?: string | null;
  email?: string | null;
  role?: { name?: string | null; displayName?: string | null } | null;
}

export interface FellowOption {
  id: string;
  name?: string | null;
  email?: string | null;
}

export interface ActivityComment {
  id: string;
  text: string;
  createdAt?: string;
  author?: { id?: string; name?: string | null } | null;
}

export interface MonthlyActivity {
  id: string;
  title: string;
  description?: string | null;
  startDate: string;
  endDate?: string | null;
  status: string;
  componentTypeKey?: string | null;
  createdBy?: { id?: string; name?: string | null } | null;
  comments?: ActivityComment[];
}

export interface ActivitySummary {
  total: number;
  completed: number;
  inProgress: number;
  overdue: number;
}

export interface ActivityInput {
  title: string;
  description?: string;
  startDate: string;
  endDate: string;
  componentTypeKey?: string | null;
  status: string;
}

export interface EventPhotoFile {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
}

const ensure = <T>(response: ApiEnvelope<T>, fallback: string): T => {
  if (!response || response.success === false) {
    throw new Error(response?.error || response?.message || fallback);
  }
  return response.data;
};

export function resolveAssetUrl(path?: string | null): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path) || path.startsWith("data:") || path.startsWith("file:")) return path;
  return `${getApiBaseUrl()}${path.startsWith("/") ? "" : "/"}${path}`;
}

export const livelihoodApi = {
  listPrograms: async (category?: LivelihoodCategory) => {
    const suffix = category ? `?category=${encodeURIComponent(category)}` : "";
    const response = await api.get<ApiEnvelope<{ programs?: LivelihoodProgram[] }>>(
      `/api/livelihood/programs${suffix}`,
    );
    const data = ensure(response, "Failed to load livelihood programs");
    return data.programs || [];
  },

  getProgram: async (id: string) =>
    ensure(await api.get<ApiEnvelope<LivelihoodProgram>>(`/api/livelihood/programs/${id}`), "Failed to load program"),

  createProgram: async (payload: {
    name: string;
    description?: string | null;
    components: { typeKey: string; target: number | string | null }[];
  }) =>
    ensure(
      await api.post<ApiEnvelope<LivelihoodProgram>>("/api/livelihood/programs", payload),
      "Failed to create program",
    ),

  updateProgram: async (
    id: string,
    payload: {
      name?: string;
      description?: string | null;
      totalTarget?: number | string | null;
      components?: { typeKey: string; target: number | string | null }[];
    },
  ) =>
    ensure(
      await api.patch<ApiEnvelope<LivelihoodProgram>>(`/api/livelihood/programs/${id}`, payload),
      "Failed to update program",
    ),

  deleteProgram: (id: string) =>
    api.del<ApiEnvelope<null>>(`/api/livelihood/programs/${id}`).then((r) => ensure(r, "Failed to delete program")),

  listTypes: async (category?: "FARM" | "NON_FARM") => {
    const params = new URLSearchParams();
    if (category) params.set("category", category);
    params.set("includeInactive", "1");
    const response = await api.get<ApiEnvelope<LivelihoodType[]>>(`/api/livelihood/types?${params}`);
    return ensure(response, "Failed to load livelihood types") || [];
  },

  createType: async (payload: LivelihoodTypeInput) =>
    ensure(await api.post<ApiEnvelope<LivelihoodType>>("/api/livelihood/types", payload), "Failed to create type"),

  updateType: async (id: string, payload: Partial<LivelihoodTypeInput> & { active?: boolean }) =>
    ensure(
      await api.patch<ApiEnvelope<LivelihoodType>>(`/api/livelihood/types/${id}`, payload),
      "Failed to update type",
    ),

  listBeneficiaries: async () => {
    const response = await api.get<ApiEnvelope<BeneficiaryOption[]>>("/api/beneficiaries");
    return ensure(response, "Failed to load participants") || [];
  },

  enroll: async (
    programId: string,
    payload: {
      beneficiaryId: string;
      components: { typeKey: string; attributes: Record<string, unknown>; notes?: string | null }[];
    },
  ) =>
    ensure(
      await api.post<ApiEnvelope<unknown>>(`/api/livelihood/programs/${programId}/assignments`, payload),
      "Failed to enroll participant",
    ),

  updateAssignment: async (
    programId: string,
    assignmentId: string,
    payload: { attributes: Record<string, unknown>; notes?: string | null },
  ) =>
    ensure(
      await api.patch<ApiEnvelope<unknown>>(
        `/api/livelihood/programs/${programId}/assignments/${assignmentId}`,
        payload,
      ),
      "Failed to update assignment",
    ),

  deleteAssignment: (programId: string, assignmentId: string) =>
    api
      .del<ApiEnvelope<null>>(`/api/livelihood/programs/${programId}/assignments/${assignmentId}`)
      .then((r) => ensure(r, "Failed to remove assignment")),

  listManagers: async () => {
    const response = await api.get<ApiEnvelope<StaffOption[]>>("/api/users?permission=livelihood");
    return ensure(response, "Failed to load staff") || [];
  },

  assignManager: (programId: string, userId: string) =>
    api
      .post<ApiEnvelope<unknown>>(`/api/livelihood/programs/${programId}/program-managers`, { userId })
      .then((r) => ensure(r, "Failed to assign staff")),

  removeManager: (programId: string, userId: string) =>
    api
      .remove<ApiEnvelope<null>>(`/api/livelihood/programs/${programId}/program-managers`, { userId })
      .then((r) => ensure(r, "Failed to remove staff")),

  listFellows: async () => {
    const response = await api.get<ApiEnvelope<FellowOption[]>>("/api/fellows?all=1");
    return ensure(response, "Failed to load fellows") || [];
  },

  assignFellow: (programId: string, fellowId: string) =>
    api
      .post<ApiEnvelope<unknown>>(`/api/livelihood/programs/${programId}/fellows`, { fellowId })
      .then((r) => ensure(r, "Failed to assign fellow")),

  removeFellow: (programId: string, fellowId: string) =>
    api
      .remove<ApiEnvelope<null>>(`/api/livelihood/programs/${programId}/fellows`, { fellowId })
      .then((r) => ensure(r, "Failed to remove fellow")),

  logEvent: (
    programId: string,
    payload: {
      livelihoodId?: string;
      eventType: string;
      eventDate: string;
      quantity?: string;
      notes?: string;
      recordedBy?: string;
      photo?: EventPhotoFile | null;
    },
  ) => {
    const form = new FormData();
    if (payload.livelihoodId) form.append("livelihoodId", payload.livelihoodId);
    form.append("programId", programId);
    form.append("eventType", payload.eventType);
    form.append("eventDate", payload.eventDate);
    if (payload.quantity) form.append("quantity", payload.quantity);
    if (payload.notes) form.append("notes", payload.notes);
    if (payload.recordedBy) form.append("recordedBy", payload.recordedBy);
    if (payload.photo) {
      form.append("photo", {
        uri: payload.photo.uri,
        name: payload.photo.fileName || `livelihood-event-${Date.now()}.jpg`,
        type: payload.photo.mimeType || "image/jpeg",
      } as unknown as Blob);
    }
    return api
      .upload<ApiEnvelope<ActivityEvent>>("/api/livelihood/events", form)
      .then((r) => ensure(r, "Failed to log event"));
  },

  updateEvent: async (
    eventId: string,
    payload: {
      eventType: string;
      eventDate: string;
      quantity: string | null;
      notes: string | null;
      recordedBy: string | null;
    },
  ) =>
    ensure(
      await api.patch<ApiEnvelope<ActivityEvent>>(`/api/livelihood/events/${eventId}`, payload),
      "Failed to update event",
    ),

  deleteEvent: (eventId: string) =>
    api.del<ApiEnvelope<null>>(`/api/livelihood/events/${eventId}`).then((r) => ensure(r, "Failed to delete event")),

  listActivities: async (programId: string, month: string, component?: string) => {
    const params = new URLSearchParams({ month });
    if (component) params.set("component", component);
    const response = await api.get<ApiEnvelope<MonthlyActivity[]>>(
      `/api/livelihood/programs/${programId}/activities?${params}`,
    );
    if (!response?.success) throw new Error(response?.error || "Failed to load activities");
    return { activities: response.data || [], summary: response.meta?.summary || null };
  },

  createActivity: async (programId: string, payload: ActivityInput) =>
    ensure(
      await api.post<ApiEnvelope<MonthlyActivity>>(`/api/livelihood/programs/${programId}/activities`, payload),
      "Failed to add activity",
    ),

  updateActivity: async (programId: string, activityId: string, payload: Partial<ActivityInput>) =>
    ensure(
      await api.patch<ApiEnvelope<MonthlyActivity>>(
        `/api/livelihood/programs/${programId}/activities/${activityId}`,
        payload,
      ),
      "Failed to update activity",
    ),

  deleteActivity: (programId: string, activityId: string) =>
    api
      .del<ApiEnvelope<null>>(`/api/livelihood/programs/${programId}/activities/${activityId}`)
      .then((r) => ensure(r, "Failed to delete activity")),

  addComment: async (programId: string, activityId: string, text: string) =>
    ensure(
      await api.post<ApiEnvelope<ActivityComment>>(
        `/api/livelihood/programs/${programId}/activities/${activityId}/comments`,
        { text },
      ),
      "Failed to post comment",
    ),

  deleteComment: (programId: string, activityId: string, commentId: string) =>
    api
      .del<ApiEnvelope<null>>(
        `/api/livelihood/programs/${programId}/activities/${activityId}/comments/${commentId}`,
      )
      .then((r) => ensure(r, "Failed to delete comment")),
};
