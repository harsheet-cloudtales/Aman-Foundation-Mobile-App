import {
  AttendanceModal,
  type AttendanceLog,
} from "@/components/attendance/AttendanceModal";
import { AttendanceTimer } from "@/components/attendance/AttendanceTimer";
import { HolidayBanner } from "@/components/dashboard/HolidayBanner";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { TaskAnalytics } from "@/components/dashboard/TaskAnalytics";
import { TeamToday } from "@/components/dashboard/TeamToday";
import { api } from "@/lib/api";
import { getDashboardSections } from "@/lib/navigation";
import { getISTDateKey } from "@/lib/time";
import { useAuth } from "@/lib/useAuth";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

interface DashboardConfig {
  source?: string;
  kpiKeys?: string[] | null;
  linkKeys?: string[] | null;
}

interface ConfigResponse {
  success: boolean;
  data: DashboardConfig;
}

const attendanceButtonTheme = (state: "check-in" | "check-out" | "done") => {
  if (state === "check-in") {
    return { backgroundColor: "#059669", icon: "login" as const, label: "Check In" };
  }
  if (state === "check-out") {
    return { backgroundColor: "#dc2626", icon: "logout" as const, label: "Check Out" };
  }
  return {
    backgroundColor: "#64748b",
    icon: "check-circle" as const,
    label: "Shift Completed",
  };
};

export default function Dashboard() {
  const { user, can } = useAuth();

  const [config, setConfig] = useState<DashboardConfig>({});
  const [refreshing, setRefreshing] = useState(false);
  const [attendanceOpen, setAttendanceOpen] = useState(false);
  const [todayLog, setTodayLog] = useState<AttendanceLog | null>(null);

  const role = user?.roleName;
  const canWriteAttendance = can("self-attendance", "WRITE");

  const loadConfig = useCallback(async () => {
    try {
      const response = await api.get<ConfigResponse>("/api/dashboard/config");
      if (response?.success && response.data) setConfig(response.data);
    } catch {
      // Dashboard config is optional; defaults are used.
    }
  }, []);

  const loadAttendance = useCallback(async () => {
    try {
      const response = await api.get<{
        success: boolean;
        data: AttendanceLog[];
      }>("/api/attendance?self=1");
      const today = getISTDateKey();
      const log =
        (response.data || []).find(
          (entry) =>
            entry.logdate === today &&
            (!entry.userId || !user?.id || entry.userId === user.id),
        ) || null;
      setTodayLog(log);
    } catch {
      setTodayLog(null);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadConfig();
    void loadAttendance();
  }, [loadConfig, loadAttendance]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    Promise.all([loadConfig(), loadAttendance()]).finally(() =>
      setRefreshing(false),
    );
  }, [loadConfig, loadAttendance]);

  const sections = getDashboardSections(role, can, config.linkKeys);

  const attendanceState: "check-in" | "check-out" | "done" = !todayLog?.intimelog
    ? "check-in"
    : !todayLog?.outtimelog
      ? "check-out"
      : "done";
  const attendanceTheme = attendanceButtonTheme(attendanceState);

  return (
    <>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={["#1a7a5e"]}
          />
        }
      >
        <View style={styles.pageHeader}>
          <View style={{ flex: 1, minWidth: 150 }}>
            <Text style={styles.title}>Dashboard</Text>
            <Text style={styles.subtitle}>
              {user?.name
                ? `Welcome back, ${user.name}`
                : "Overview of your programs and impact"}
            </Text>
          </View>
          <View style={styles.attendanceRow}>
            {todayLog?.intimelog ? (
              <AttendanceTimer log={todayLog} compact />
            ) : null}
            {canWriteAttendance ? (
              <TouchableOpacity
                style={[
                  styles.attendanceButton,
                  { backgroundColor: attendanceTheme.backgroundColor },
                ]}
                onPress={() => setAttendanceOpen(true)}
                activeOpacity={0.85}
              >
                <MaterialIcons
                  name={attendanceTheme.icon}
                  size={16}
                  color="#fff"
                />
                <Text style={styles.attendanceButtonText}>
                  {attendanceTheme.label}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <HolidayBanner />
        <TaskAnalytics />
        <TeamToday />

        {sections.length > 0 ? (
          <View style={styles.quickLinks}>
            <View style={styles.quickHeader}>
              <MaterialIcons name="apps" size={19} color="#475569" />
              <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>Quick Links</Text>
              <View style={styles.quickCount}><Text style={styles.quickCountText}>{sections.length} {sections.length === 1 ? "section" : "sections"}</Text></View>
            </View>
            {sections.map((section) => (
              <SectionCard key={section.id} section={section} />
            ))}
          </View>
        ) : null}

        <View style={{ height: 12 }} />
      </ScrollView>

      <AttendanceModal
        visible={attendanceOpen}
        onClose={() => {
          setAttendanceOpen(false);
          void loadAttendance();
        }}
        onStatusChange={setTodayLog}
      />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f8fafc" },
  content: { padding: 16, paddingBottom: 24 },
  pageHeader: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 10, marginBottom: 14 },
  title: { fontSize: 24, fontWeight: "800", color: "#191c1d", letterSpacing: -0.3 },
  subtitle: { fontSize: 13, color: "#64748b", marginTop: 4 },
  attendanceRow: {
    alignItems: "flex-end",
    justifyContent: "center",
    gap: 6,
    flexShrink: 0,
  },
  attendanceButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 9,
    shadowColor: "#0f172a",
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  attendanceButtonText: { color: "#fff", fontSize: 12, fontWeight: "800" },
  quickLinks: { marginTop: 8 },
  quickHeader: { flexDirection: "row", alignItems: "center", gap: 7, marginBottom: 10 },
  quickCount: { backgroundColor: "#edeeef", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  quickCountText: { fontSize: 10.5, fontWeight: "800", color: "#475569" },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0f172a",
    marginBottom: 10,
  },
});
