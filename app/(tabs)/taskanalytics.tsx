import { Card, ErrorNotice, LoadingState, PageHeader, UI } from "@/components/ui/kit";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";

interface Analytics {
  counts: { total: number; completed: number; pending: number; overdue: number; dueToday: number };
  byStatus: Record<string, number>;
  byPriority: Record<string, number>;
  assignees: { name?: string; total: number; completed: number; pending?: number; overdue?: number; completionRate: number }[];
  trend: { date: string; assigned: number; completed: number; due: number }[];
}

const KPI_META: { key: keyof Analytics["counts"]; label: string; color: string }[] = [
  { key: "total", label: "Total Tasks", color: "#0f766e" },
  { key: "completed", label: "Completed", color: "#047857" },
  { key: "pending", label: "Open", color: "#b45309" },
  { key: "overdue", label: "Overdue", color: "#ba1a1a" },
  { key: "dueToday", label: "Due Today", color: "#1d4ed8" },
];

export default function TaskAnalyticsScreen() {
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const response = await api.get<{ success: boolean; data: Analytics }>("/api/tasks/analytics");
      setData(response.data);
    } catch (err) {
      setError(errorMessage(err, "Could not load task analytics."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const maxTrend = Math.max(1, ...(data?.trend || []).map((point) => Math.max(point.assigned, point.completed, point.due)));

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} colors={[UI.primary]} />}
    >
      <PageHeader title="Task Analytics" subtitle="Completion, overdue workload and team trends" />
      {error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}
      {loading ? <LoadingState label="Loading analytics..." /> : null}
      {data ? (
        <>
          <View style={styles.kpiGrid}>
            {KPI_META.map((kpi) => (
              <Card key={kpi.key} style={styles.kpiCard}>
                <Text style={[styles.kpiValue, { color: kpi.color }]}>{data.counts[kpi.key] ?? 0}</Text>
                <Text style={styles.kpiLabel}>{kpi.label}</Text>
              </Card>
            ))}
          </View>

          <Card>
            <Text style={styles.sectionTitle}>By Status</Text>
            {Object.entries(data.byStatus || {}).map(([status, count]) => (
              <View key={status} style={styles.barRow}>
                <Text style={styles.barLabel}>{status}</Text>
                <View style={styles.barTrack}><View style={[styles.barFill, { width: `${Math.min(100, (count / Math.max(1, data.counts.total)) * 100)}%` }]} /></View>
                <Text style={styles.barValue}>{count}</Text>
              </View>
            ))}
          </Card>

          <Card>
            <Text style={styles.sectionTitle}>By Priority</Text>
            {Object.entries(data.byPriority || {}).map(([priority, count]) => (
              <View key={priority} style={styles.barRow}>
                <Text style={styles.barLabel}>{priority}</Text>
                <View style={styles.barTrack}><View style={[styles.barFill, { width: `${Math.min(100, (count / Math.max(1, data.counts.total)) * 100)}%`, backgroundColor: priority === "Urgent" || priority === "High" ? "#dc2626" : priority === "Medium" ? "#d97706" : "#64748b" }]} /></View>
                <Text style={styles.barValue}>{count}</Text>
              </View>
            ))}
          </Card>

          <Card>
            <Text style={styles.sectionTitle}>Team Completion</Text>
            {!data.assignees?.length ? <Text style={styles.muted}>No assignee data available.</Text> : null}
            {(data.assignees || []).slice(0, 10).map((person, index) => (
              <View key={`${person.name}-${index}`} style={styles.personRow}>
                <View style={{ flex: 1 }}><Text style={styles.personName}>{person.name || "Unassigned"}</Text><Text style={styles.muted}>{person.completed} of {person.total} completed{person.overdue ? ` · ${person.overdue} overdue` : ""}</Text></View>
                <Text style={styles.rate}>{person.completionRate}%</Text>
              </View>
            ))}
          </Card>

          <Card>
            <Text style={styles.sectionTitle}>Last 30 Days</Text>
            <View style={styles.chart}>
              {(data.trend || []).map((point) => (
                <View key={point.date} style={styles.chartCol}>
                  <View style={[styles.chartBar, { height: Math.max(2, (point.assigned / maxTrend) * 64), backgroundColor: "#93c5fd" }]} />
                  <View style={[styles.chartBar, { height: Math.max(2, (point.completed / maxTrend) * 64), backgroundColor: UI.primary }]} />
                </View>
              ))}
            </View>
            <View style={styles.legend}><Text style={styles.legendText}>Blue: assigned</Text><Text style={styles.legendText}>Green: completed</Text></View>
          </Card>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background },
  content: { padding: 16, paddingBottom: 28 },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 2 },
  kpiCard: { width: "48%", marginBottom: 0 },
  kpiValue: { fontSize: 26, fontWeight: "800" },
  kpiLabel: { fontSize: 12.5, color: UI.muted, marginTop: 3 },
  sectionTitle: { fontSize: 15, fontWeight: "800", color: UI.text, marginBottom: 10 },
  barRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 9 },
  barLabel: { width: 82, fontSize: 12, color: UI.muted },
  barTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: "#eef2f6", overflow: "hidden" },
  barFill: { height: 8, borderRadius: 4, backgroundColor: UI.primary },
  barValue: { width: 30, textAlign: "right", fontSize: 12, fontWeight: "700", color: UI.text },
  muted: { fontSize: 12, color: UI.muted, lineHeight: 18 },
  personRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: "#f1f5f9" },
  personName: { fontSize: 14, fontWeight: "700", color: UI.text },
  rate: { fontSize: 16, fontWeight: "800", color: UI.primary },
  chart: { height: 72, flexDirection: "row", alignItems: "flex-end", gap: 2 },
  chartCol: { flex: 1, flexDirection: "row", alignItems: "flex-end", gap: 1, height: 68 },
  chartBar: { flex: 1, borderRadius: 2 },
  legend: { flexDirection: "row", gap: 16, marginTop: 10 },
  legendText: { fontSize: 11.5, color: UI.muted },
});
