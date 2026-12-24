import { api } from "@/lib/api";
import type { AttendanceLogLike } from "@/lib/attendance";

export interface AttendanceRole {
  name?: string | null;
  displayName?: string | null;
  rank?: number | null;
}

export interface AttendanceLogUser {
  name?: string | null;
  email?: string | null;
  department?: string | null;
  role?: AttendanceRole | null;
}

export interface AttendanceTaskDetail {
  id?: string;
  text?: string | null;
  description?: string | null;
  completed?: boolean;
  completionDate?: string | null;
  timeSlot?: string | null;
}

export interface AttendanceLogRecord extends AttendanceLogLike {
  id: string;
  userId?: string;
  email?: string | null;
  user?: AttendanceLogUser | null;
  logdate?: string | null;
  checkInLat?: number | null;
  checkInLng?: number | null;
  checkInAccuracy?: number | null;
  checkOutLat?: number | null;
  checkOutLng?: number | null;
  checkOutAccuracy?: number | null;
  checkInSelfie?: string | null;
  checkOutSelfie?: string | null;
  lessonPlanText?: string | null;
  lessonPlanFiles?: string[] | null;
  isTeachingDay?: boolean | null;
  taskDetails?: AttendanceTaskDetail[];
}

export interface AttendanceDetailUser {
  name?: string | null;
  email?: string | null;
  department?: string | null;
  role?: AttendanceRole | null;
}

export interface AttendanceLeave {
  id: string;
  type?: string | null;
  leaveTypeKey?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  dates?: string | null;
  days?: number | string | null;
  reason?: string | null;
}

export interface AttendanceHoliday {
  id?: string;
  dateKey: string;
  name?: string | null;
  type?: string | null;
}

export interface AttendanceDetailResponse {
  success: boolean;
  user: AttendanceDetailUser;
  data: AttendanceLogRecord[];
  leaves: AttendanceLeave[];
  holidays: AttendanceHoliday[];
}

export interface AttendanceListResponse {
  success: boolean;
  data: AttendanceLogRecord[];
}

export interface TodayLeaveItem {
  id: string;
  user?: {
    id?: string;
    name?: string | null;
    avatar?: string | null;
    department?: string | null;
    role?: AttendanceRole | null;
  } | null;
  leaveTypes?: string[] | null;
  dates?: string | null;
  startDate?: string | null;
  endDate?: string | null;
}

export interface TodayLeaveResponse {
  success: boolean;
  data: TodayLeaveItem[];
  meta?: { date?: string; hasTeam?: boolean };
}

export const attendanceApi = {
  list: (params?: { self?: boolean; includeDrafts?: boolean }) => {
    const search = new URLSearchParams();
    if (params?.self) search.set("self", "1");
    if (params?.includeDrafts) search.set("includeDrafts", "1");
    const query = search.toString();
    return api.get<AttendanceListResponse>(
      `/api/attendance${query ? `?${query}` : ""}`,
    );
  },
  detail: (userId: string) =>
    api.get<AttendanceDetailResponse>(
      `/api/attendance/${encodeURIComponent(userId)}`,
    ),
  todayLeaves: () => api.get<TodayLeaveResponse>("/api/leaves/today"),
};
