import { WebDateField } from "@/components/ui/FormFields";
import { Pagination } from "@/components/ui/Pagination";
import {
  EmptyState,
  ErrorNotice,
  LoadingState,
  UI,
} from "@/components/ui/kit";
import { SHIFT_LABEL, computeAttendanceMetrics } from "@/lib/attendance";
import {
  attendanceStatusTone,
  filterAndSortAttendanceLogs,
} from "@/lib/attendanceDetail";
import { errorMessage } from "@/lib/format";
import { isProgramStaffRole } from "@/lib/roles";
import {
  attendanceApi,
  type AttendanceLogRecord,
} from "@/lib/services/attendance";
import { useAuth } from "@/lib/useAuth";
import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { DailyTasksModal } from "./DailyTasksModal";
import { OnLeaveToday } from "./OnLeaveToday";

const PER_PAGE = 10;

type SortKey = "employee" | "status" | "hours" | "login";

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "employee", label: "Employee" },
  { key: "status", label: "Status" },
  { key: "hours", label: "Work Hours" },
  { key: "login", label: "Login Time" },
];

const STATUS_PILL_COLORS = {
  green: { bg: "#ecfdf5", fg: "#047857", border: "#d1fae5", dot: "#10b981" },
  red: { bg: "#fff1f2", fg: "#be123c", border: "#ffe4e6", dot: "#f43f5e" },
  blue: { bg: "#eff6ff", fg: "#1d4ed8", border: "#dbeafe", dot: "#3b82f6" },
} as const;

/** Attendance Logs ledger, mirroring web /hr/attendance. */
export function AttendanceLogsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const role = user?.roleName || "";
  const canReview =
    role === "ADMIN" || role === "HR" || isProgramStaffRole(role);

  const [logs, setLogs] = useState<AttendanceLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("login");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [currentPage, setCurrentPage] = useState(1);

  const [selectedTaskLog, setSelectedTaskLog] =
    useState<AttendanceLogRecord | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const response = await attendanceApi.list();
      setLogs(response.data || []);
    } catch (err) {
      setError(errorMessage(err, "Could not load attendance data."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [search, fromDate, toDate, sortKey, sortDir]);

  const filteredLogs = useMemo(
    () =>
      filterAndSortAttendanceLogs(logs, {
        search: canReview ? search : "",
        from: fromDate,
        to: toDate,
        sortKey,
        sortDir,
      }),
    [logs, canReview, search, fromDate, toDate, sortKey, sortDir],
  );

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / PER_PAGE));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const pageItems = useMemo(
    () =>
      filteredLogs.slice(
        (safePage - 1) * PER_PAGE,
        safePage * PER_PAGE,
      ),
    [filteredLogs, safePage],
  );

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "employee" ? "asc" : "desc");
    }
  };

  const openDetail = (log: AttendanceLogRecord) => {
    if (!log.userId) return;
    router.push(`/attendance/${log.userId}` as never);
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void load(true);
          }}
          colors={[UI.primary]}
        />
      }
    >
      <Text style={styles.eyebrow}>
        {canReview ? "ADMINISTRATION MODULE" : "SELF SERVICE"}
      </Text>
      <Text style={styles.pageTitle}>
        {canReview ? "Human Resources & Personnel" : "My Attendance"}
      </Text>

      {canReview ? <OnLeaveToday /> : null}

      <View style={styles.ledgerCard}>
        <Text style={styles.ledgerTitle}>
          {canReview ? "Daily Attendance Ledger" : "My Attendance"}
        </Text>
        <Text style={styles.officeHours}>Office hours: {SHIFT_LABEL}</Text>

        {canReview ? (
          <View style={styles.searchBox}>
            <MaterialIcons name="search" size={18} color={UI.muted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search employee..."
              placeholderTextColor="#94a3b8"
              style={styles.searchInput}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
        ) : null}

        <View style={styles.dateRow}>
          <WebDateField
            label="From date"
            compact
            value={fromDate}
            onChange={setFromDate}
            max={toDate || undefined}
            containerStyle={styles.dateField}
          />
          <WebDateField
            label="To date"
            compact
            value={toDate}
            onChange={setToDate}
            min={fromDate || undefined}
            containerStyle={styles.dateField}
          />
        </View>
        {fromDate || toDate ? (
          <TouchableOpacity
            style={styles.clearDatesButton}
            onPress={() => {
              setFromDate("");
              setToDate("");
            }}
          >
            <Text style={styles.clearDatesText}>Clear dates</Text>
          </TouchableOpacity>
        ) : null}

        <Text style={styles.helperText}>
          Showing latest record per employee within the selected dates.
        </Text>

        <View style={styles.sortRow}>
          <Text style={styles.sortLabel}>Sort:</Text>
          {SORT_OPTIONS.map((option) => {
            const active = sortKey === option.key;
            return (
              <TouchableOpacity
                key={option.key}
                onPress={() => toggleSort(option.key)}
                style={[styles.sortChip, active && styles.sortChipActive]}
              >
                <Text
                  style={[
                    styles.sortChipText,
                    active && styles.sortChipTextActive,
                  ]}
                >
                  {option.label}
                </Text>
                <Text
                  style={[
                    styles.sortArrow,
                    active && styles.sortChipTextActive,
                  ]}
                >
                  {active ? (sortDir === "asc" ? "▲" : "▼") : "↕"}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}
        {loading ? <LoadingState label="Loading attendance data..." /> : null}

        {!loading && !error && pageItems.length === 0 ? (
          <EmptyState
            icon="co-present"
            title="No attendance records found."
            message="Attendance records will appear here after check-ins."
          />
        ) : null}

        {!loading &&
          !error &&
          pageItems.map((log) => {
            const name = log.user?.name || log.email || "Unknown";
            const initial = name.charAt(0).toUpperCase();
            const metrics = computeAttendanceMetrics(log);
            const tone = attendanceStatusTone(log.workstatus);
            const palette = STATUS_PILL_COLORS[tone];
            const taskCount = Array.isArray(log.taskDetails)
              ? log.taskDetails.length
              : 0;
            const workHoursText = metrics?.autoClosed
              ? "—"
              : log.workhours || metrics?.workHours || "N/A";

            return (
              <Pressable
                key={log.id}
                onPress={() => openDetail(log)}
                style={({ pressed }) => [
                  styles.employeeCard,
                  pressed && { opacity: 0.82 },
                ]}
              >
                <View style={styles.employeeHeader}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{initial}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.employeeName}>{name}</Text>
                    {log.email ? (
                      <Text style={styles.employeeEmail} numberOfLines={2}>
                        {log.email}
                      </Text>
                    ) : null}
                  </View>
                </View>

                <View style={styles.fieldsGrid}>
                  <View style={styles.fieldBox}>
                    <Text style={styles.fieldLabel}>Status</Text>
                    <View
                      style={[
                        styles.statusPill,
                        { backgroundColor: palette.bg, borderColor: palette.border },
                      ]}
                    >
                      <View
                        style={[styles.statusDot, { backgroundColor: palette.dot }]}
                      />
                      <Text style={[styles.statusText, { color: palette.fg }]}>
                        {log.workstatus || "Working"}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.fieldBox}>
                    <Text style={styles.fieldLabel}>Work Hours</Text>
                    <Text style={styles.fieldValue}>{workHoursText}</Text>
                    {(metrics?.extraSeconds || 0) > 0 ? (
                      <Text style={styles.extraText}>
                        +{metrics?.extraHours} extra
                      </Text>
                    ) : null}
                    {metrics?.autoClosed ? (
                      <Text style={styles.autoClosedText}>Auto checkout</Text>
                    ) : null}
                  </View>

                  <View style={styles.fieldBox}>
                    <Text style={styles.fieldLabel}>Login Time</Text>
                    <Text style={styles.fieldValueBold}>
                      {log.intimelog || "N/A"}
                    </Text>
                  </View>

                  <View style={styles.fieldBox}>
                    <Text style={styles.fieldLabel}>Daily Tasks</Text>
                    {taskCount > 0 ? (
                      <Pressable
                        onPress={(event) => {
                          event.stopPropagation();
                          setSelectedTaskLog(log);
                        }}
                        style={styles.tasksButton}
                      >
                        <MaterialIcons name="check-box" size={18} color="#2563eb" />
                        <Text style={styles.tasksButtonText}>
                          {taskCount} {taskCount === 1 ? "task" : "tasks"}
                        </Text>
                      </Pressable>
                    ) : (
                      <View style={styles.noTasksRow}>
                        <MaterialIcons name="close" size={17} color="#94a3b8" />
                        <Text style={styles.noTasksText}>No tasks</Text>
                      </View>
                    )}
                  </View>
                </View>

                <View style={styles.actionsRow}>
                  <TouchableOpacity
                    onPress={(event) => {
                      event.stopPropagation();
                      openDetail(log);
                    }}
                  >
                    <Text style={styles.viewDetailsText}>View Details</Text>
                  </TouchableOpacity>
                </View>
              </Pressable>
            );
          })}

        {!loading && filteredLogs.length > 0 ? (
          <Pagination
            currentPage={safePage}
            totalItems={filteredLogs.length}
            perPage={PER_PAGE}
            onPageChange={setCurrentPage}
          />
        ) : null}
      </View>

      <DailyTasksModal
        visible={Boolean(selectedTaskLog)}
        log={selectedTaskLog}
        onClose={() => setSelectedTaskLog(null)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background },
  content: { padding: 16, paddingBottom: 28 },
  eyebrow: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.7,
    color: UI.primary,
    textTransform: "uppercase",
    marginBottom: 5,
  },
  pageTitle: {
    fontSize: 23,
    fontWeight: "800",
    color: UI.text,
    letterSpacing: -0.3,
    marginBottom: 14,
  },
  ledgerCard: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(226,232,240,0.8)",
    padding: 14,
    shadowColor: "#0f172a",
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  ledgerTitle: { fontSize: 19, fontWeight: "800", color: UI.text },
  officeHours: { fontSize: 11.5, color: UI.muted, marginTop: 3, marginBottom: 12 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 9,
    paddingHorizontal: 11,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    height: 42,
    fontSize: 14,
    color: UI.text,
  },
  dateRow: { flexDirection: "row", gap: 8, alignItems: "flex-end" },
  dateField: { flex: 1, minWidth: 0, marginBottom: 0 },
  clearDatesButton: {
    alignSelf: "flex-start",
    marginTop: 8,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  clearDatesText: { fontSize: 11.5, fontWeight: "700", color: "#475569" },
  helperText: {
    fontSize: 11.5,
    color: UI.muted,
    marginTop: 9,
    marginBottom: 10,
    lineHeight: 16,
  },
  sortRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    marginBottom: 12,
  },
  sortLabel: { fontSize: 11, fontWeight: "700", color: UI.muted },
  sortChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 5,
    backgroundColor: "#ffffff",
  },
  sortChipActive: { borderColor: UI.primary, backgroundColor: UI.primarySoft },
  sortChipText: { fontSize: 11, fontWeight: "700", color: "#475569" },
  sortChipTextActive: { color: UI.primary },
  sortArrow: { fontSize: 10, color: "#94a3b8" },
  employeeCard: {
    borderWidth: 1,
    borderColor: "#e1e3e4",
    borderRadius: 12,
    backgroundColor: "#ffffff",
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 10,
    marginBottom: 10,
    shadowColor: "#0f172a",
    shadowOpacity: 0.03,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  employeeHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#dbeafe",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 14, fontWeight: "800", color: "#2563eb" },
  employeeName: { fontSize: 14, fontWeight: "800", color: UI.text },
  employeeEmail: { fontSize: 11.5, color: "#64748b", marginTop: 2 },
  fieldsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 10,
    rowGap: 10,
  },
  fieldBox: { width: "47%", flexGrow: 1, minWidth: 0 },
  fieldLabel: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.5,
    color: UI.muted,
    textTransform: "uppercase",
    marginBottom: 4,
  },
  statusPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    maxWidth: "100%",
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 10.5, fontWeight: "700", flexShrink: 1 },
  fieldValue: { fontSize: 12.5, fontWeight: "600", color: UI.text },
  fieldValueBold: { fontSize: 13, fontWeight: "800", color: UI.text },
  extraText: { fontSize: 10.5, fontWeight: "800", color: "#059669", marginTop: 2 },
  autoClosedText: { fontSize: 10.5, fontWeight: "700", color: "#d97706", marginTop: 2 },
  tasksButton: { flexDirection: "row", alignItems: "center", gap: 4 },
  tasksButtonText: { fontSize: 12, fontWeight: "600", color: "#2563eb" },
  noTasksRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  noTasksText: { fontSize: 12, color: "#94a3b8" },
  actionsRow: {
    alignItems: "flex-end",
    borderTopWidth: 1,
    borderTopColor: "#e1e3e4",
    marginTop: 11,
    paddingTop: 9,
  },
  viewDetailsText: { fontSize: 12.5, fontWeight: "800", color: "#2563eb" },
});
