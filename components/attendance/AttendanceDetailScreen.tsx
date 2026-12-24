import {
  ErrorNotice,
  LoadingState,
  StackScreen,
  UI,
} from "@/components/ui/kit";
import { SHIFT_LABEL } from "@/lib/attendance";
import {
  MONTH_NAMES,
  WEEKDAY_LABELS,
  buildCalendarDays,
  buildHolidayByDate,
  buildLeaveByDate,
  buildProcessedAttendance,
  computeMonthAnalytics,
  type AttendanceDayStatus,
  type ProcessedAttendanceDay,
} from "@/lib/attendanceDetail";
import {
  exportAttendanceCsv,
  exportAttendancePdf,
} from "@/lib/attendanceReport";
import { errorMessage } from "@/lib/format";
import { isProgramStaffRole } from "@/lib/roles";
import {
  attendanceApi,
  type AttendanceDetailResponse,
  type AttendanceLeave,
} from "@/lib/services/attendance";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { AttendanceDayModal } from "./AttendanceDayModal";
import { LeaveDetailsModal } from "./LeaveDetailsModal";

const STATUS_BACKGROUNDS: Record<AttendanceDayStatus, string> = {
  logged: "#d1fae5",
  calculating: "#dbeafe",
  holiday: "#f3f4f6",
  leave: "#fef9c3",
  absent: "#ffe4e6",
};

function MonthNavigator({
  currentDate,
  onMonthChange,
  onYearChange,
}: {
  currentDate: Date;
  onMonthChange: (direction: number) => void;
  onYearChange: (direction: number) => void;
}) {
  return (
    <View style={styles.navigator}>
      <TouchableOpacity
        onPress={() => onYearChange(-1)}
        style={styles.navButton}
        accessibilityLabel="Previous year"
      >
        <Text style={styles.navButtonText}>{"<<"}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={() => onMonthChange(-1)}
        style={styles.navButton}
        accessibilityLabel="Previous month"
      >
        <Text style={styles.navButtonText}>{"<"}</Text>
      </TouchableOpacity>
      <Text style={styles.navLabel} numberOfLines={1}>
        {MONTH_NAMES[currentDate.getMonth()]} {currentDate.getFullYear()}
      </Text>
      <TouchableOpacity
        onPress={() => onMonthChange(1)}
        style={styles.navButton}
        accessibilityLabel="Next month"
      >
        <Text style={styles.navButtonText}>{">"}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={() => onYearChange(1)}
        style={styles.navButton}
        accessibilityLabel="Next year"
      >
        <Text style={styles.navButtonText}>{">>"}</Text>
      </TouchableOpacity>
    </View>
  );
}

function SummaryCard({
  label,
  value,
  backgroundColor,
  borderColor,
  valueColor,
  note,
  noteColor,
}: {
  label: string;
  value: string | number;
  backgroundColor: string;
  borderColor: string;
  valueColor: string;
  note?: string;
  noteColor?: string;
}) {
  return (
    <View
      style={[
        styles.summaryCard,
        { backgroundColor, borderColor },
      ]}
    >
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={[styles.summaryValue, { color: valueColor }]}>{value}</Text>
      {note ? (
        <Text style={[styles.summaryNote, { color: noteColor || UI.muted }]}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

/** Web-parity employee attendance detail screen. */
export function AttendanceDetailScreen({ userId }: { userId: string }) {
  const router = useRouter();
  const [detail, setDetail] = useState<AttendanceDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentDate, setCurrentDate] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [selectedDate, setSelectedDate] =
    useState<ProcessedAttendanceDay | null>(null);
  const [selectedLeave, setSelectedLeave] = useState<AttendanceLeave | null>(
    null,
  );
  const [exporting, setExporting] = useState<"csv" | "pdf" | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!userId) return;
      if (!silent) setLoading(true);
      setError(null);
      try {
        const response = await attendanceApi.detail(userId);
        setDetail(response);
      } catch (err) {
        setError(errorMessage(err, "Could not load attendance details."));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const processedData = useMemo(
    () => buildProcessedAttendance(detail?.data || []),
    [detail?.data],
  );
  const leaveByDate = useMemo(
    () => buildLeaveByDate(detail?.leaves || []),
    [detail?.leaves],
  );
  const holidayByDate = useMemo(
    () => buildHolidayByDate(detail?.holidays || []),
    [detail?.holidays],
  );
  const analytics = useMemo(
    () =>
      computeMonthAnalytics({
        processedData,
        currentDate,
        leaveByDate,
        holidayByDate,
      }),
    [processedData, currentDate, leaveByDate, holidayByDate],
  );
  const calendarDays = useMemo(
    () =>
      buildCalendarDays({
        currentDate,
        processedData,
        leaveByDate,
        holidayByDate,
      }),
    [currentDate, processedData, leaveByDate, holidayByDate],
  );

  const handleMonthChange = (direction: number) => {
    setCurrentDate(
      new Date(currentDate.getFullYear(), currentDate.getMonth() + direction, 1),
    );
  };
  const handleYearChange = (direction: number) => {
    setCurrentDate(
      new Date(currentDate.getFullYear() + direction, currentDate.getMonth(), 1),
    );
  };

  const exportInput = useMemo(
    () => ({
      year: currentDate.getFullYear(),
      monthIndex: currentDate.getMonth(),
      processedData,
      leaveByDate,
      holidayByDate,
    }),
    [currentDate, processedData, leaveByDate, holidayByDate],
  );

  const handleExport = async (kind: "csv" | "pdf") => {
    if (exporting || !detail) return;
    setExporting(kind);
    try {
      if (kind === "csv") {
        await exportAttendanceCsv(exportInput, detail.user?.name);
      } else {
        await exportAttendancePdf({
          userName: detail.user?.name,
          input: exportInput,
        });
      }
    } catch (err) {
      console.error("Attendance export failed:", err);
      Alert.alert(
        "Export failed",
        `Failed to export attendance ${kind.toUpperCase()}. Please try again.`,
      );
    } finally {
      setExporting(null);
    }
  };

  if (loading && !detail) {
    return (
      <StackScreen title="Attendance Details" onBack={() => router.back()}>
        <LoadingState label="Loading details..." />
      </StackScreen>
    );
  }

  if (error && !detail) {
    return (
      <StackScreen title="Attendance Details" onBack={() => router.back()}>
        <ErrorNotice message={error} onRetry={() => void load()} />
      </StackScreen>
    );
  }

  if (!detail?.user) {
    return (
      <StackScreen title="Attendance Details" onBack={() => router.back()}>
        <Text style={styles.notFound}>User not found.</Text>
      </StackScreen>
    );
  }

  const user = detail.user;
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const showLessonPlan = !isProgramStaffRole(user.role?.name);

  return (
    <StackScreen
      title={`Employee: ${user.name || "Employee"}`}
      subtitle={`${user.email || "—"} · ${user.department || "Unassigned"}`}
      onBack={() => router.back()}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        void load(true);
      }}
    >
      {error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}

      <View style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>Attendance Summary</Text>
            <Text style={styles.sectionSubtitle}>
              {MONTH_NAMES[month]} {year} · Office hours: {SHIFT_LABEL}
            </Text>
          </View>
        </View>

        <MonthNavigator
          currentDate={currentDate}
          onMonthChange={handleMonthChange}
          onYearChange={handleYearChange}
        />

        <View style={styles.exportRow}>
          <TouchableOpacity
            style={[styles.exportButton, styles.csvButton]}
            disabled={Boolean(exporting)}
            onPress={() => void handleExport("csv")}
          >
            {exporting === "csv" ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : null}
            <Text style={styles.exportButtonText}>Export CSV</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.exportButton, styles.pdfButton]}
            disabled={Boolean(exporting)}
            onPress={() => void handleExport("pdf")}
          >
            {exporting === "pdf" ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : null}
            <Text style={styles.exportButtonText}>Export PDF</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.cardsGrid}>
          <SummaryCard
            label="Total Days"
            value={analytics.totalDays}
            backgroundColor="rgba(239,246,255,0.6)"
            borderColor="#dbeafe"
            valueColor="#1d4ed8"
          />
          <SummaryCard
            label="Days Present"
            value={analytics.loggedDays}
            backgroundColor="rgba(236,253,245,0.6)"
            borderColor="#d1fae5"
            valueColor="#047857"
          />
          <SummaryCard
            label="Absent Days"
            value={analytics.absentDays}
            backgroundColor="rgba(255,241,242,0.6)"
            borderColor="#ffe4e6"
            valueColor="#be123c"
          />
          <SummaryCard
            label="Attendance %"
            value={`${analytics.attendancePercentage}%`}
            backgroundColor="rgba(250,245,255,0.6)"
            borderColor="#f3e8ff"
            valueColor="#7e22ce"
          />
          <SummaryCard
            label="Extra Hours"
            value={analytics.extraHours}
            backgroundColor="rgba(240,253,250,0.6)"
            borderColor="#ccfbf1"
            valueColor="#0f766e"
          />
        </View>

        <View style={styles.cardsGrid}>
          <SummaryCard
            label="Average Check-in"
            value={analytics.averageCheckInTime}
            backgroundColor="#f8fafc"
            borderColor="#f1f5f9"
            valueColor="#1e293b"
          />
          <SummaryCard
            label="Average Check-out"
            value={analytics.averageCheckOutTime}
            backgroundColor="#f8fafc"
            borderColor="#f1f5f9"
            valueColor="#1e293b"
          />
          <SummaryCard
            label="Tasks Completed"
            value={`${analytics.tasksCompleted} / ${analytics.tasksTotal}`}
            backgroundColor="#f8fafc"
            borderColor="#f1f5f9"
            valueColor="#1e293b"
          />
          <SummaryCard
            label="Leaves Taken"
            value={analytics.leaveDays}
            backgroundColor="rgba(255,251,235,0.6)"
            borderColor="#fef3c7"
            valueColor="#92400e"
            note="Approved leave days"
            noteColor="#b45309"
          />
          <SummaryCard
            label="Weekly Off"
            value={analytics.weeklyOffDays}
            backgroundColor="#f8fafc"
            borderColor="#e2e8f0"
            valueColor="#334155"
            note="Sundays not worked"
            noteColor="#94a3b8"
          />
          <SummaryCard
            label="Holidays"
            value={analytics.holidayDays}
            backgroundColor="rgba(245,243,255,0.6)"
            borderColor="#ede9fe"
            valueColor="#5b21b6"
            note="Holidays not worked"
            noteColor="#6d28d9"
          />
        </View>
      </View>

      <View style={styles.sectionCard}>
        <View style={styles.calendarHeader}>
          <Text style={styles.calendarTitle}>
            Monthly Attendance - {MONTH_NAMES[month]} {year}
          </Text>
        </View>
        <MonthNavigator
          currentDate={currentDate}
          onMonthChange={handleMonthChange}
          onYearChange={handleYearChange}
        />

        <View style={styles.calendarBox}>
          <View style={styles.weekdayRow}>
            {WEEKDAY_LABELS.map((label) => (
              <View key={label} style={styles.weekdayCell}>
                <Text style={styles.weekdayText}>{label}</Text>
              </View>
            ))}
          </View>
          <View style={styles.calendarGrid}>
            {Array.from({ length: firstDayOfMonth }).map((_, index) => (
              <View
                key={`empty-${index}`}
                style={[styles.dayCell, styles.emptyDayCell]}
              />
            ))}
            {calendarDays.map((item) => {
              const { dayData, holiday, leave, isWeekend } = item;
              const background = dayData
                ? STATUS_BACKGROUNDS[dayData.status] || "#ffffff"
                : holiday || isWeekend
                  ? STATUS_BACKGROUNDS.holiday
                  : leave
                    ? STATUS_BACKGROUNDS.leave
                    : "#ffffff";
              const clickable =
                Boolean(dayData) ||
                Boolean(leave && !holiday && !isWeekend);
              const dotColor = dayData
                ? "#334155"
                : holiday
                  ? "#8b5cf6"
                  : leave
                    ? "#f59e0b"
                    : null;

              return (
                <Pressable
                  key={item.day}
                  disabled={!clickable}
                  onPress={() => {
                    if (dayData) setSelectedDate(dayData);
                    else if (leave && !holiday && !isWeekend) setSelectedLeave(leave);
                  }}
                  style={[styles.dayCell, { backgroundColor: background }]}
                  accessibilityLabel={`${item.dateKey}${
                    dayData ? ` ${dayData.status}` : holiday ? ` ${holiday.name || "Holiday"}` : isWeekend ? " Weekly Off" : leave ? ` Leave: ${leave.type || "Leave"}` : ""
                  }`}
                >
                  <Text
                    style={[
                      styles.dayNumber,
                      item.isToday && { color: "#2563eb" },
                    ]}
                  >
                    {item.day}
                  </Text>
                  {dotColor ? (
                    <View
                      style={[styles.dayDot, { backgroundColor: dotColor }]}
                    />
                  ) : null}
                  {item.isToday ? (
                    <View pointerEvents="none" style={styles.todayRing} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      <LeaveDetailsModal
        leave={selectedLeave}
        onClose={() => setSelectedLeave(null)}
      />
      <AttendanceDayModal
        day={selectedDate}
        showLessonPlan={showLessonPlan}
        onClose={() => setSelectedDate(null)}
      />
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  notFound: {
    fontSize: 14,
    color: UI.muted,
    textAlign: "center",
    paddingVertical: 40,
  },
  sectionCard: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    padding: 14,
    marginBottom: 14,
    shadowColor: "#191c1d",
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 17, fontWeight: "800", color: "#1f2937" },
  sectionSubtitle: { fontSize: 11.5, color: "#6b7280", marginTop: 3, lineHeight: 16 },
  navigator: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f1f5f9",
    borderRadius: 9,
    padding: 3,
    marginBottom: 10,
  },
  navButton: {
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 7,
  },
  navButtonText: { fontSize: 13, fontWeight: "800", color: "#475569" },
  navLabel: {
    flex: 1,
    textAlign: "center",
    fontSize: 13,
    fontWeight: "700",
    color: "#1e293b",
  },
  exportRow: { flexDirection: "row", gap: 8, marginBottom: 12 },
  exportButton: {
    flex: 1,
    minHeight: 40,
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 10,
  },
  csvButton: { backgroundColor: "#2563eb" },
  pdfButton: { backgroundColor: "#059669" },
  exportButtonText: { color: "#ffffff", fontSize: 13, fontWeight: "700" },
  cardsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 8,
  },
  summaryCard: {
    width: "48%",
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: 9,
    padding: 11,
    minHeight: 74,
  },
  summaryLabel: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#64748b",
    textTransform: "uppercase",
  },
  summaryValue: { fontSize: 21, fontWeight: "800", marginTop: 4 },
  summaryNote: { fontSize: 9.5, marginTop: 3, lineHeight: 13 },
  calendarHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  calendarTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: "800",
    color: "#1f2937",
  },
  calendarBox: {
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 10,
    overflow: "hidden",
    marginTop: 2,
  },
  weekdayRow: {
    flexDirection: "row",
    backgroundColor: "#f9fafb",
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  weekdayCell: {
    width: `${100 / 7}%`,
    alignItems: "center",
    paddingVertical: 8,
    borderRightWidth: 1,
    borderRightColor: "#e5e7eb",
  },
  weekdayText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#6b7280",
    textTransform: "uppercase",
  },
  calendarGrid: { flexDirection: "row", flexWrap: "wrap" },
  dayCell: {
    width: `${100 / 7}%`,
    height: 56,
    alignItems: "center",
    paddingTop: 6,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#f3f4f6",
    position: "relative",
  },
  emptyDayCell: { backgroundColor: "rgba(249,250,251,0.6)" },
  dayNumber: { fontSize: 12, fontWeight: "700", color: "#475569" },
  dayDot: {
    position: "absolute",
    bottom: 7,
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  todayRing: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 2,
    borderColor: "#3b82f6",
  },
});
