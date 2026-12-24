import { api } from "@/lib/api";

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  meta?: Record<string, unknown>;
  message?: string;
}

export interface TaskUser {
  id: string;
  name?: string | null;
  email?: string | null;
  avatar?: string | null;
  role?: { name?: string; displayName?: string | null } | null;
}

export interface TaskComment {
  id: string;
  text: string;
  authorId: string;
  createdAt: string;
  author?: TaskUser | null;
}

export interface TaskDocument {
  id: string;
  name: string;
  url: string;
  mimeType?: string | null;
  size?: number | null;
  createdAt: string;
}

export interface Task {
  id: string;
  title: string;
  description?: string | null;
  assigneeId: string;
  assignedById?: string | null;
  plannedDate?: string | null;
  deadline?: string | null;
  priority: string;
  status: string;
  timeSlot?: string | null;
  completionDate?: string | null;
  createdAt?: string;
  assignee?: TaskUser | null;
  assignedBy?: TaskUser | null;
  comments?: TaskComment[];
  documents?: TaskDocument[];
}

export interface TaskPayload {
  title: string;
  description?: string;
  assigneeId?: string;
  plannedDate: string;
  deadline: string;
  priority: string;
  status?: string;
  timeSlot?: string;
}

export const TASK_STATUSES = ["Pending", "In Progress", "Completed", "Blocked", "Cancelled"];
export const TASK_PRIORITIES = ["Low", "Medium", "High", "Urgent"];

export const tasksApi = {
  list: (view = "mine") =>
    api.get<ApiEnvelope<Task[]>>(`/api/tasks?view=${encodeURIComponent(view)}`),
  get: (id: string) => api.get<ApiEnvelope<Task>>(`/api/tasks/${id}`),
  assignable: () => api.get<ApiEnvelope<TaskUser[]>>("/api/tasks/assignable"),
  create: (payload: TaskPayload) => api.post<ApiEnvelope<Task>>("/api/tasks", payload),
  update: (id: string, payload: Partial<TaskPayload>) =>
    api.patch<ApiEnvelope<Task>>(`/api/tasks/${id}`, payload),
  remove: (id: string) => api.del<ApiEnvelope<null>>(`/api/tasks/${id}`),
  addComment: (id: string, text: string) =>
    api.post<ApiEnvelope<TaskComment>>(`/api/tasks/${id}/comments`, { text }),
  removeComment: (taskId: string, commentId: string) =>
    api.del<ApiEnvelope<null>>(`/api/tasks/${taskId}/comments?commentId=${commentId}`),
  uploadDocuments: (id: string, formData: FormData) =>
    api.upload<ApiEnvelope<TaskDocument[]>>(`/api/tasks/${id}/documents`, formData),
  removeDocument: (taskId: string, documentId: string) =>
    api.del<ApiEnvelope<null>>(`/api/tasks/${taskId}/documents?documentId=${documentId}`),
};
