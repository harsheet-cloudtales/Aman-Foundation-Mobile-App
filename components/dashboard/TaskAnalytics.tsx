import { Badge, Button, Card, EmptyState, ErrorNotice, LoadingState, SelectField, Sheet, TextField, UI, statusTone } from "@/components/ui/kit";
import { CompactSelect } from "@/components/ui/CompactSelect";
import { Pagination } from "@/components/ui/Pagination";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { getISTDateKey } from "@/lib/time";
import { useAuth } from "@/lib/useAuth";
import { usePagination } from "@/lib/usePagination";
import { MaterialIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import Svg, { Circle, Polyline } from "react-native-svg";

const STATUS_COLORS: Record<string, string> = {
  Pending: "#f59e0b",
  "In Progress": "#3b82f6",
  Completed: "#10b981",
  Blocked: "#ef4444",
  Cancelled: "#94a3b8",
};
const PRIORITY_COLORS: Record<string, string> = { Low: "#94a3b8", Medium: "#3b82f6", High: "#f59e0b", Urgent: "#ef4444" };
const STATUS_OPTIONS = ["Pending", "In Progress", "Completed", "Blocked", "Cancelled"];
const PRIORITY_OPTIONS = ["Urgent", "High", "Medium", "Low"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

interface Counts { total: number; completed: number; pending: number; overdue: number; dueToday?: number }
interface TrendItem { date: string; assigned: number; completed: number; due: number }
interface AssigneeRow {
  id?: string | null; name: string; role?: string | null; total: number; completed: number; overdue?: number; completionRate: number;
  tasks?: { id: string; title: string; status: string; priority?: string }[];
}
interface AnalyticsData {
  counts: Counts; byStatus: Record<string, number>; byPriority: Record<string, number>; trend: TrendItem[];
  calendar: Record<string, { total: number; incomplete: number }>; assignees: AssigneeRow[];
  today: { date: string; counts: Counts; byStatus: Record<string, number>; byPriority: Record<string, number>; assignees: AssigneeRow[]; calendar: Record<string, { total: number; incomplete: number }> };
}

function niceTicks(maxValue: number, count = 4) {
  const safeMax = Math.max(1, Math.ceil(maxValue || 0));
  const rawStep = safeMax / count;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep || 1));
  const residual = rawStep / magnitude;
  const step = Math.max(1, Math.round((residual <= 1 ? 1 : residual <= 2 ? 2 : residual <= 5 ? 5 : 10) * magnitude));
  const top = Math.ceil(safeMax / step) * step;
  const ticks: number[] = [];
  for (let value = 0; value <= top; value += step) ticks.push(value);
  return ticks;
}

function shortDate(dateKey?: string) {
  if (!dateKey) return "";
  const date = new Date(`${dateKey}T12:00:00+05:30`);
  if (Number.isNaN(date.getTime())) return dateKey;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
}

function dayLabel(dateKey?: string) {
  if (!dateKey) return "";
  const date = new Date(`${dateKey}T12:00:00+05:30`);
  return Number.isNaN(date.getTime()) ? dateKey : date.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

function DonutChart({ data, colors, emptyLabel }: { data?: Record<string, number>; colors: Record<string, string>; emptyLabel: string }) {
  const entries = Object.entries(data || {}).filter(([, value]) => Number(value) > 0);
  const total = entries.reduce((sum, [, value]) => sum + Number(value), 0);
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  if (!entries.length) return <Text style={styles.emptyChart}>{emptyLabel}</Text>;
  return (
    <View style={styles.donutWrap}>
      <View style={styles.donutBox}>
        <Svg width="100%" height="100%" viewBox="0 0 140 140">
          <Circle cx="70" cy="70" r={radius} fill="none" stroke="#f1f5f9" strokeWidth="18" />
          {entries.map(([label, value]) => {
            const length = (Number(value) / total) * circumference;
            const segment = (
              <Circle
                key={label}
                cx="70" cy="70" r={radius} fill="none" stroke={colors[label] || "#64748b"} strokeWidth="18"
                strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={-offset}
                transform="rotate(-90 70 70)"
              />
            );
            offset += length;
            return segment;
          })}
        </Svg>
        <View style={styles.donutCenter}>
          <Text style={styles.donutTotal}>{total}</Text>
          <Text style={styles.donutCaption}>TOTAL</Text>
        </View>
      </View>
      <View style={{ flex: 1, gap: 7 }}>
        {entries.map(([label, value]) => (
          <View key={label} style={styles.legendRow}>
            <View style={[styles.legendDot, { backgroundColor: colors[label] || "#64748b" }]} />
            <Text style={styles.legendLabel} numberOfLines={1}>{label}</Text>
            <Text style={styles.legendValue}>{value}</Text>
            <Text style={styles.legendPct}>{Math.round((Number(value) / total) * 100)}%</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function TrendChart({ trend }: { trend: TrendItem[] }) {
  const [visible, setVisible] = useState({ assigned: true, completed: true });
  const series = trend || [];
  const max = Math.max(1, ...series.map((item) => Math.max(item.assigned, item.completed)));
  const ticks = niceTicks(max);
  const axisMax = ticks[ticks.length - 1] || 1;
  const y = (value: number) => 100 - (Math.max(0, value) / axisMax) * 100;
  const points = (key: "assigned" | "completed") =>
    series.map((item, index) => `${((index + 0.5) / Math.max(1, series.length)) * 100},${y(item[key])}`).join(" ");
  const labelStep = Math.max(1, Math.ceil(series.length / 4));
  return (
    <View>
      <View style={styles.chartLegendRow}>
        {[
          { key: "assigned" as const, label: "Assigned", color: "#3b82f6" },
          { key: "completed" as const, label: "Completed", color: "#10b981" },
        ].map((item) => (
          <TouchableOpacity key={item.key} onPress={() => setVisible((current) => ({ ...current, [item.key]: !current[item.key] }))} style={[styles.chartLegend, !visible[item.key] && { opacity: 0.35 }]}>
            <View style={[styles.legendDot, { backgroundColor: item.color }]} />
            <Text style={styles.chartLegendText}>{item.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={styles.chartArea}>
        <View style={styles.yAxis}>
          {[...ticks].reverse().map((tick) => <Text key={tick} style={styles.axisText}>{tick}</Text>)}
        </View>
        <View style={styles.plot}>
          {ticks.map((tick) => <View key={tick} pointerEvents="none" style={[styles.gridLine, { top: `${y(tick)}%` }]} />)}
          <Svg style={StyleSheet.absoluteFillObject} viewBox="0 0 100 100" preserveAspectRatio="none">
            {visible.assigned ? <Polyline points={points("assigned")} fill="none" stroke="#3b82f6" strokeWidth="2.2" vectorEffect="non-scaling-stroke" /> : null}
            {visible.completed ? <Polyline points={points("completed")} fill="none" stroke="#10b981" strokeWidth="2.2" vectorEffect="non-scaling-stroke" /> : null}
          </Svg>
        </View>
      </View>
      <View style={styles.xAxis}>
        <View style={{ width: 28 }} />
        <View style={styles.xLabels}>
          {series.map((item, index) => (index % labelStep === 0 || index === series.length - 1) ? (
            <Text key={item.date} style={[styles.xLabel, { left: `${((index + 0.5) / Math.max(1, series.length)) * 100}%` }]}>{shortDate(item.date)}</Text>
          ) : null)}
        </View>
      </View>
    </View>
  );
}

function TodayBarChart({ counts }: { counts: Counts }) {
  const total = counts?.total || 0;
  const completed = counts?.completed || 0;
  const ticks = niceTicks(Math.max(total, completed));
  const axisMax = ticks[ticks.length - 1] || 1;
  const bars = [{ label: "Assigned", value: total, color: "#3b82f6" }, { label: "Completed", value: completed, color: "#10b981" }];
  return (
    <View>
      <Text style={styles.pendingText}>{counts.pending || 0} pending</Text>
      <View style={styles.chartArea}>
        <View style={styles.yAxis}>
          {[...ticks].reverse().map((tick) => <Text key={tick} style={styles.axisText}>{tick}</Text>)}
        </View>
        <View style={styles.plot}>
          {ticks.map((tick) => <View key={tick} style={[styles.gridLine, { top: `${100 - (tick / axisMax) * 100}%` }]} />)}
          <View style={styles.barsRow}>
            {bars.map((bar) => (
              <View key={bar.label} style={styles.barCol}>
                <View style={[styles.bar, { height: `${bar.value ? Math.max((bar.value / axisMax) * 100, 3) : 0}%`, backgroundColor: bar.color }]} />
              </View>
            ))}
          </View>
        </View>
      </View>
      <View style={styles.xAxis}>
        <View style={{ width: 28 }} />
        <View style={styles.barLabels}>
          {bars.map((bar) => <View key={bar.label} style={styles.barLabelCol}><Text style={styles.axisText}>{bar.label.toUpperCase()}</Text><Text style={styles.barLabelValue}>{bar.value}</Text></View>)}
        </View>
      </View>
    </View>
  );
}

function TodayTaskList({ tasks = [] }: { tasks?: AssigneeRow["tasks"] }) {
  if (!tasks?.length) return <Text style={styles.smallMuted}>No tasks</Text>;
  return (
    <View style={{ gap: 5 }}>
      {tasks.map((task) => (
        <View key={task.id} style={styles.dayTaskRow}>
          <View style={[styles.taskDot, { backgroundColor: STATUS_COLORS[task.status] || "#94a3b8" }]} />
          <Text style={[styles.todayTaskTitle, task.status === "Completed" && { textDecorationLine: "line-through", color: "#94a3b8" }]} numberOfLines={2}>{task.title}</Text>
          <Badge label={task.status} tone={statusTone(task.status)} />
        </View>
      ))}
    </View>
  );
}

function CalendarHeatmap({ calendar, showingToday, data }: { calendar?: Record<string, { total: number; incomplete: number }>; showingToday: boolean; data: AnalyticsData }) {
  const router = useRouter();
  const now = new Date();
  const [monthDate, setMonthDate] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [dayTasks, setDayTasks] = useState<any[]>([]);
  const [dayLoading, setDayLoading] = useState(false);
  const [dayError, setDayError] = useState<string | null>(null);
  const [daySearch, setDaySearch] = useState("");
  const [dayStatus, setDayStatus] = useState("all");
  const [dayPriority, setDayPriority] = useState("all");

  useEffect(() => {
    if (showingToday) {
      const current = new Date();
      setMonthDate(new Date(current.getFullYear(), current.getMonth(), 1));
    }
  }, [showingToday]);

  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: { day: number | null; key?: string; total: number; incomplete: number }[] = [];
  for (let index = 0; index < firstDay; index += 1) cells.push({ day: null, total: 0, incomplete: 0 });
  for (let day = 1; day <= daysInMonth; day += 1) {
    const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const entry = calendar?.[key];
    cells.push({ day, key, total: entry?.total || 0, incomplete: entry?.incomplete || 0 });
  }
  while (cells.length % 7 !== 0) cells.push({ day: null, total: 0, incomplete: 0 });
  const max = Math.max(1, ...cells.map((cell) => cell.total));
  const todayKey = getISTDateKey();

  const openDay = async (dateKey: string) => {
    setSelectedDate(dateKey); setDayTasks([]); setDayError(null); setDayLoading(true);
    setDaySearch(""); setDayStatus("all"); setDayPriority("all");
    try {
      const response = await api.get<{ success: boolean; data: { tasks: any[] } }>(`/api/tasks/analytics?deadline=${encodeURIComponent(dateKey)}`);
      setDayTasks(response.data?.tasks || []);
    } catch (error) {
      setDayError(error instanceof Error ? error.message : "Failed to load tasks.");
    } finally { setDayLoading(false); }
  };

  const filteredTasks = useMemo(() => {
    const term = daySearch.trim().toLowerCase();
    return dayTasks.filter((task) => {
      if (dayStatus !== "all" && task.status !== dayStatus) return false;
      if (dayPriority !== "all" && task.priority !== dayPriority) return false;
      if (term && !`${task.title || ""} ${task.assignee?.name || ""}`.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [dayTasks, daySearch, dayStatus, dayPriority]);
  const pager = usePagination(filteredTasks, 5);

  return (
    <View>
      <View style={styles.calendarNav}>
        <TouchableOpacity onPress={() => setMonthDate(new Date(year, month - 1, 1))} style={styles.calendarArrow}><MaterialIcons name="chevron-left" size={22} color={UI.text} /></TouchableOpacity>
        <Text style={styles.calendarMonth}>{MONTHS[month]} {year}</Text>
        <TouchableOpacity onPress={() => setMonthDate(new Date(year, month + 1, 1))} style={styles.calendarArrow}><MaterialIcons name="chevron-right" size={22} color={UI.text} /></TouchableOpacity>
      </View>
      <View style={styles.weekRow}>{WEEKDAYS.map((day) => <Text key={day} style={styles.weekDay}>{day}</Text>)}</View>
      <View style={styles.calendarGrid}>
        {cells.map((cell, index) => {
          if (!cell.day) return <View key={`blank-${index}`} style={styles.calendarCell} />;
          const intensity = cell.total === 0 ? 0.04 : 0.15 + (cell.total / max) * 0.75;
          const hasIncomplete = cell.incomplete > 0;
          const color = hasIncomplete ? "217, 119, 6" : "26, 122, 94";
          const isToday = cell.key === todayKey;
          return (
            <Pressable key={cell.key} disabled={cell.total === 0} onPress={() => cell.key && openDay(cell.key)} style={styles.calendarCell}>
              <View style={[styles.calendarDay, isToday && styles.calendarToday, { backgroundColor: `rgba(${color}, ${intensity})` }]}>
                <Text style={styles.calendarDayText}>{cell.day}</Text>
                {cell.total > 0 ? <View style={[styles.calendarCountBadge, { backgroundColor: hasIncomplete ? "rgba(217,119,6,0.85)" : "rgba(4,120,87,0.85)" }]}><Text style={styles.calendarCountText}>{cell.total}</Text></View> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.calendarLegend}>
        <View style={styles.calendarLegendRow}>
          <View style={[styles.legendSwatch, { backgroundColor: "rgba(4,120,87,0.85)" }]} /><Text style={styles.calendarLegendText}>Completed only</Text>
          <View style={[styles.legendSwatch, { backgroundColor: "rgba(217,119,6,0.85)", marginLeft: 8 }]} /><Text style={styles.calendarLegendText}>Incomplete</Text>
          <View style={[styles.legendSwatch, styles.legendToday, { marginLeft: 8 }]} /><Text style={styles.calendarLegendText}>Today</Text>
        </View>
        <View style={styles.calendarLegendRow}>
          <Text style={styles.calendarLegendText}>Less</Text>
          {[0.04, 0.2, 0.4, 0.6, 0.9].map((alpha) => <View key={alpha} style={[styles.legendSwatch, { backgroundColor: `rgba(26,122,94,${alpha})` }]} />)}
          <Text style={styles.calendarLegendText}>More</Text>
        </View>
      </View>

      <Sheet visible={Boolean(selectedDate)} title="Tasks due" onClose={() => setSelectedDate(null)}>
        {selectedDate ? <Text style={styles.sheetSubtitle}>{dayLabel(selectedDate)} · {dayTasks.length} deadline{dayTasks.length === 1 ? "" : "s"}</Text> : null}
        <View style={styles.sheetFilters}>
          <View style={styles.sheetSearchBox}><MaterialIcons name="search" size={15} color={UI.muted} /><TextInput value={daySearch} onChangeText={setDaySearch} placeholder="Search task or assignee" placeholderTextColor="#94a3b8" style={styles.sheetSearchInput} /></View>
          <CompactSelect value={dayStatus} options={[{ label: "All statuses", value: "all" }, ...STATUS_OPTIONS.map((value) => ({ label: value, value }))]} onChange={setDayStatus} />
          <CompactSelect value={dayPriority} options={[{ label: "All priorities", value: "all" }, ...PRIORITY_OPTIONS.map((value) => ({ label: value, value }))]} onChange={setDayPriority} />
        </View>
        <Text style={styles.showingText}>Showing {filteredTasks.length} of {dayTasks.length} tasks</Text>
        {dayError ? <ErrorNotice message={dayError} onRetry={() => selectedDate && openDay(selectedDate)} /> : null}
        {dayLoading ? <LoadingState label="Loading day's tasks..." /> : null}
        {!dayLoading && !dayError && !filteredTasks.length ? <EmptyState icon="event-busy" title="No tasks due" message="No tasks match this date and filters." /> : null}
        {!dayLoading && pager.pageItems.map((task) => (
          <Pressable key={task.id} onPress={() => { setSelectedDate(null); router.push(`/task/${task.id}` as never); }} style={styles.dayTaskCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.dayTaskTitle}>{task.title}</Text>
              <Text style={styles.smallMuted}>{task.assignee?.name || "Unassigned"} · {task.priority}</Text>
            </View>
            <Badge label={task.status} tone={statusTone(task.status)} />
          </Pressable>
        ))}
        {filteredTasks.length > 0 ? <Pagination currentPage={pager.currentPage} totalPages={pager.totalPages} totalItems={filteredTasks.length} perPage={5} onPageChange={pager.setCurrentPage} compact /> : null}
      </Sheet>
    </View>
  );
}

function AssigneeSection({ rows, showingToday, badge }: { rows: AssigneeRow[]; showingToday: boolean; badge: string }) {
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const roles = useMemo(() => [...new Set(rows.map((row) => row.role).filter(Boolean))].sort() as string[], [rows]);
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = rows.map((row) => {
      const tasks = showingToday ? (row.tasks || []).filter((task) => (statusFilter === "all" || task.status === statusFilter) && (priorityFilter === "all" || task.priority === priorityFilter)) : [];
      return { ...row, tasks };
    }).filter((row) => {
      if (roleFilter !== "all" && row.role !== roleFilter) return false;
      if (showingToday && (statusFilter !== "all" || priorityFilter !== "all") && !(row.tasks || []).length) return false;
      if (!term) return true;
      return (row.name || "").toLowerCase().includes(term) || (row.tasks || []).some((task) => (task.title || "").toLowerCase().includes(term));
    });
    return list.sort((a, b) => (b.total || 0) - (a.total || 0));
  }, [rows, showingToday, roleFilter, statusFilter, priorityFilter, search]);
  const pager = usePagination(filtered, showingToday ? 8 : 10);
  const active = search || roleFilter !== "all" || statusFilter !== "all" || priorityFilter !== "all";

  return (
    <View style={styles.assigneeCard}>
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.cardTitle}>By Assignee</Text>
        <View style={styles.badgePill}><Text style={styles.badgePillText}>{badge}</Text></View>
      </View>
      <View style={styles.searchBox}>
        <MaterialIcons name="search" size={18} color={UI.muted} />
        <TextInput value={search} onChangeText={setSearch} placeholder={showingToday ? "Search name or task" : "Search name"} placeholderTextColor="#94a3b8" style={styles.searchInput} />
      </View>
      <View style={styles.compactFilterRow}>
        <CompactSelect value={roleFilter} options={[{ label: "All roles", value: "all" }, ...roles.map((role) => ({ label: role.replace(/_/g, " "), value: role }))]} onChange={setRoleFilter} style={{ flex: 1 }} />
        {showingToday ? (
          <>
            <CompactSelect value={statusFilter} options={[{ label: "All statuses", value: "all" }, ...STATUS_OPTIONS.map((value) => ({ label: value, value }))]} onChange={setStatusFilter} style={{ flex: 1 }} />
            <CompactSelect value={priorityFilter} options={[{ label: "All priorities", value: "all" }, ...PRIORITY_OPTIONS.map((value) => ({ label: value, value }))]} onChange={setPriorityFilter} style={{ flex: 1 }} />
          </>
        ) : null}
      </View>
      <View style={styles.countRow}>
        <Text style={styles.smallMuted}>{filtered.length} {filtered.length === 1 ? "person" : "people"}</Text>
        {active ? <TouchableOpacity onPress={() => { setSearch(""); setRoleFilter("all"); setStatusFilter("all"); setPriorityFilter("all"); }}><Text style={styles.resetText}>Reset filters</Text></TouchableOpacity> : null}
      </View>
      {!filtered.length ? <Text style={styles.emptyChart}>{rows.length ? "No assignees match these filters." : "No assignee data yet."}</Text> : null}
      {pager.pageItems.map((row) => (
        <View key={row.id || row.name} style={styles.assigneeRow}>
          <View style={styles.assigneeTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.assigneeName}>{row.name}</Text>
              <Text style={styles.smallMuted}>{row.role ? row.role.replace(/_/g, " ") : "—"}</Text>
            </View>
            <Text style={styles.assigneeRate}>{row.completionRate}%</Text>
          </View>
          {showingToday ? <View style={{ marginTop: 9 }}><TodayTaskList tasks={row.tasks} /></View> : null}
          <View style={styles.metricGrid}>
            <View style={styles.metricBox}><Text style={styles.metricLabel}>TOTAL</Text><Text style={styles.metricValue}>{row.total}</Text></View>
            <View style={[styles.metricBox, { backgroundColor: "#ecfdf5" }]}><Text style={[styles.metricLabel, { color: "#047857" }]}>COMPLETED</Text><Text style={[styles.metricValue, { color: "#047857" }]}>{showingToday ? `${row.completed} / ${row.total}` : row.completed}</Text></View>
            {!showingToday ? <View style={[styles.metricBox, { backgroundColor: "#fff1f2" }]}><Text style={[styles.metricLabel, { color: "#be123c" }]}>OVERDUE</Text><Text style={[styles.metricValue, { color: "#be123c" }]}>{row.overdue || 0}</Text></View> : null}
          </View>
          <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.min(100, row.completionRate || 0)}%` }]} /></View>
        </View>
      ))}
      {filtered.length > 0 ? <Pagination currentPage={pager.currentPage} totalPages={pager.totalPages} totalItems={filtered.length} perPage={showingToday ? 8 : 10} onPageChange={pager.setCurrentPage} /> : null}
    </View>
  );
}

export function TaskAnalytics() {
  const { user, can } = useAuth();
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState<"today" | "all">("today");
  const allowed = can("task-analytics") || String(user?.roleName || "").toUpperCase() === "ADMIN";

  const load = useCallback(async () => {
    if (!allowed) return;
    setLoading(true);
    try {
      const response = await api.get<{ success: boolean; data: AnalyticsData }>("/api/tasks/analytics");
      setData(response.data); setError(null);
    } catch (err) { setError(err instanceof Error ? err.message : "Failed to load analytics."); }
    finally { setLoading(false); }
  }, [allowed]);
  useEffect(() => { void load(); }, [load]);
  if (!allowed) return null;
  const today = range === "today";
  const counts: Counts = today
    ? { ...(data?.today?.counts || { total: 0, completed: 0, pending: 0, overdue: 0 }), dueToday: data?.counts?.dueToday || 0 }
    : data?.counts || { total: 0, completed: 0, pending: 0, overdue: 0, dueToday: 0 };
  const kpis = [
    { label: "Total", value: counts.total, icon: "checklist", bg: "#f1f5f9", fg: "#334155" },
    { label: "Completed", value: counts.completed, icon: "task-alt", bg: "#d1fae5", fg: "#047857" },
    { label: "Pending", value: counts.pending, icon: "pending-actions", bg: "#fef3c7", fg: "#b45309" },
    { label: "Overdue", value: counts.overdue, icon: "warning-amber", bg: "#ffe4e6", fg: "#be123c" },
    { label: "Due Today", value: counts.dueToday || 0, icon: "today", bg: "#dbeafe", fg: "#1d4ed8" },
  ];

  return (
    <View style={styles.section}>
      <View style={styles.titleRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionTitle}>Task Analytics</Text>
          <Text style={styles.sectionSubtitle}>
            {String(user?.roleName || "").toUpperCase() === "ADMIN"
              ? "Organisation-wide task volume, completion and deadline trends."
              : String(user?.roleName || "").toUpperCase() === "FELLOW"
                ? "Your tasks and tasks you assigned."
                : "Your tasks, your team's tasks and tasks you assigned."}
          </Text>
        </View>
      </View>
      <View style={styles.rangePill}>
        {(["today", "all"] as const).map((value) => (
          <TouchableOpacity key={value} onPress={() => setRange(value)} style={[styles.rangeOption, range === value && styles.rangeOptionActive]}>
            <Text style={[styles.rangeOptionText, range === value && { color: "#fff" }]}>{value === "today" ? "Today" : "All time"}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? <View style={styles.loadingBox}><ActivityIndicator color={UI.primary} /><Text style={styles.smallMuted}>Loading analytics...</Text></View> : null}
      {error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}
      {!loading && data ? (
        <>
          <Text style={styles.caption}>{today ? `TODAY · ${dayLabel(data.today?.date).toUpperCase()}` : "ALL TIME"}</Text>
          <View style={styles.kpiGrid}>
            {kpis.map((kpi, index) => (
              <View key={kpi.label} style={[styles.kpiCard, index === kpis.length - 1 && { width: "100%" }]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.kpiLabel}>{kpi.label}</Text>
                  <Text style={styles.kpiValue}>{kpi.value}</Text>
                </View>
                <View style={[styles.kpiIcon, { backgroundColor: kpi.bg }]}><MaterialIcons name={kpi.icon as never} size={20} color={kpi.fg} /></View>
              </View>
            ))}
          </View>

          <View style={styles.chartCard}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.cardTitle}>Assigned vs Completed</Text>
              <View style={styles.badgePill}><Text style={styles.badgePillText}>{today ? "TODAY" : "LAST 30 DAYS"}</Text></View>
            </View>
            {today ? <TodayBarChart counts={data.today.counts} /> : <TrendChart trend={data.trend} />}
          </View>

          <View style={styles.chartCard}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.cardTitle}>Deadline Calendar</Text>
              <View style={styles.badgePill}><Text style={styles.badgePillText}>{today ? "TODAY" : "ALL TIME"}</Text></View>
            </View>
            <CalendarHeatmap calendar={today ? data.today?.calendar : data.calendar} showingToday={today} data={data} />
          </View>

          <View style={styles.chartCard}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.cardTitle}>Tasks by Priority</Text>
              <View style={styles.badgePill}><Text style={styles.badgePillText}>{today ? "TODAY" : "ALL TIME"}</Text></View>
            </View>
            <DonutChart data={today ? data.today?.byPriority : data.byPriority} colors={PRIORITY_COLORS} emptyLabel={today ? "No tasks today." : "No priority data yet."} />
          </View>

          <View style={styles.chartCard}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.cardTitle}>Tasks by Status</Text>
              <View style={styles.badgePill}><Text style={styles.badgePillText}>{today ? "TODAY" : "ALL TIME"}</Text></View>
            </View>
            <DonutChart data={today ? data.today?.byStatus : data.byStatus} colors={STATUS_COLORS} emptyLabel={today ? "No tasks today." : "No status data yet."} />
          </View>

          {today ? (
            <AssigneeSection rows={data.today?.assignees || []} showingToday badge={dayLabel(data.today?.date)} />
          ) : (
            <AssigneeSection rows={data.assignees || []} showingToday={false} badge="All time" />
          )}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 18 },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginBottom: 8 },
  sectionTitle: { fontSize: 19, fontWeight: "800", color: UI.text, letterSpacing: -0.2 },
  sectionSubtitle: { fontSize: 13, color: UI.muted, marginTop: 3, lineHeight: 18 },
  rangePill: { flexDirection: "row", alignSelf: "flex-start", backgroundColor: "#fff", borderRadius: 999, borderWidth: 1, borderColor: UI.border, padding: 3, marginBottom: 10 },
  rangeOption: { paddingHorizontal: 13, paddingVertical: 6, borderRadius: 999 },
  rangeOptionActive: { backgroundColor: UI.primary },
  rangeOptionText: { fontSize: 11.5, fontWeight: "800", color: "#475569" },
  caption: { fontSize: 10.5, fontWeight: "800", letterSpacing: 0.8, color: UI.muted, marginBottom: 8 },
  loadingBox: { alignItems: "center", paddingVertical: 32, gap: 8 },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 12 },
  kpiCard: { width: "48%", backgroundColor: "#fff", borderRadius: 12, borderWidth: 1, borderColor: UI.border, padding: 12, flexDirection: "row", alignItems: "center", gap: 8 },
  kpiLabel: { fontSize: 10.5, fontWeight: "800", letterSpacing: 0.7, color: UI.muted, textTransform: "uppercase" },
  kpiValue: { fontSize: 23, fontWeight: "800", color: UI.text, marginTop: 3 },
  kpiIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  chartCard: { backgroundColor: "#fff", borderRadius: 12, borderWidth: 1, borderColor: UI.border, padding: 14, marginBottom: 12 },
  sectionHeaderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 10 },
  cardTitle: { fontSize: 14, fontWeight: "800", color: UI.text, flex: 1 },
  badgePill: { backgroundColor: "#f1f5f9", borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  badgePillText: { fontSize: 9.5, fontWeight: "800", color: "#475569", textTransform: "uppercase" },
  smallMuted: { fontSize: 11.5, color: UI.muted, lineHeight: 16 },
  emptyChart: { fontSize: 12, color: UI.muted, textAlign: "center", paddingVertical: 24 },
  chartLegendRow: { flexDirection: "row", gap: 14, marginBottom: 8 },
  chartLegend: { flexDirection: "row", alignItems: "center", gap: 5 },
  chartLegendText: { fontSize: 11, fontWeight: "700", color: "#475569" },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  chartArea: { height: 172, flexDirection: "row", gap: 6 },
  yAxis: { width: 26, justifyContent: "space-between", alignItems: "flex-end", paddingVertical: 0 },
  axisText: { fontSize: 10, fontWeight: "600", color: "#64748b" },
  plot: { flex: 1, position: "relative", borderBottomWidth: 1.5, borderBottomColor: "#cbd5e1" },
  gridLine: { position: "absolute", left: 0, right: 0, borderTopWidth: 1, borderTopColor: "#e2e8f0" },
  xAxis: { flexDirection: "row", marginTop: 6 },
  xLabels: { flex: 1, height: 16, position: "relative" },
  xLabel: { position: "absolute", fontSize: 9.5, fontWeight: "600", color: UI.muted },
  pendingText: { fontSize: 11.5, fontWeight: "700", color: UI.warning, alignSelf: "flex-end", marginBottom: 2 },
  barsRow: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, flexDirection: "row", justifyContent: "center", alignItems: "flex-end", gap: 32 },
  barCol: { flex: 1, maxWidth: 64, height: "100%", justifyContent: "flex-end", alignItems: "center" },
  bar: { width: "100%", borderTopLeftRadius: 8, borderTopRightRadius: 8 },
  barLabels: { flex: 1, flexDirection: "row", justifyContent: "center", gap: 32 },
  barLabelCol: { flex: 1, maxWidth: 64, alignItems: "center" },
  barLabelValue: { fontSize: 12, fontWeight: "800", color: UI.text },
  donutWrap: { flexDirection: "row", alignItems: "center", gap: 12 },
  donutBox: { width: 140, height: 140 },
  donutCenter: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  donutTotal: { fontSize: 25, fontWeight: "900", color: UI.text },
  donutCaption: { fontSize: 9, fontWeight: "800", color: UI.muted, letterSpacing: 1 },
  legendRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendLabel: { flex: 1, fontSize: 11.5, fontWeight: "600", color: "#475569" },
  legendValue: { fontSize: 11.5, fontWeight: "800", color: UI.text },
  legendPct: { width: 32, textAlign: "right", fontSize: 10.5, color: UI.muted },
  calendarNav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  calendarArrow: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "#f8fafc" },
  calendarMonth: { fontSize: 12.5, fontWeight: "800", color: UI.text },
  weekRow: { flexDirection: "row" },
  weekDay: { flex: 1, textAlign: "center", fontSize: 10.5, fontWeight: "700", color: UI.muted, paddingVertical: 5 },
  calendarGrid: { flexDirection: "row", flexWrap: "wrap" },
  calendarCell: { width: "14.2857%", padding: 3 },
  calendarDay: { height: 42, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: "#f8fafc" },
  calendarToday: { borderWidth: 1.5, borderColor: UI.primary },
  calendarDayText: { fontSize: 10.5, fontWeight: "700", color: "#334155", alignSelf: "flex-start", marginLeft: 4, marginTop: 3 },
  calendarCountBadge: { alignSelf: "flex-end", borderRadius: 3, paddingHorizontal: 4, marginRight: 3, marginBottom: 3 },
  calendarCountText: { fontSize: 9, fontWeight: "900", color: "#fff" },
  calendarLegend: { marginTop: 10, gap: 6 },
  calendarLegendRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4 },
  legendSwatch: { width: 9, height: 9, borderRadius: 2 },
  legendToday: { borderWidth: 1.5, borderColor: "#10b981", backgroundColor: "transparent" },
  calendarLegendText: { fontSize: 10, color: UI.muted },
  sheetSubtitle: { fontSize: 11.5, color: UI.muted, marginBottom: 10 },
  sheetFilters: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 8 },
  sheetSearchBox: { flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 8, paddingHorizontal: 8, height: 32, flex: 1, minWidth: 150 },
  sheetSearchInput: { flex: 1, fontSize: 11.5, color: UI.text },
  showingText: { fontSize: 10.5, fontWeight: "600", color: UI.muted, marginBottom: 4 },
  compactFilterRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 8 },
  sheetSearch: { height: 42, borderRadius: 999, backgroundColor: "#f1f5f9", paddingHorizontal: 14, color: UI.text, fontSize: 13.5, marginBottom: 12 },
  dayTaskCard: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 11, borderTopWidth: 1, borderTopColor: "#f1f5f9" },
  dayTaskTitle: { fontSize: 13.5, fontWeight: "700", color: UI.text },
  dayTaskRow: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  taskDot: { width: 6, height: 6, borderRadius: 3, marginTop: 5 },
  todayTaskTitle: { flex: 1, fontSize: 11.5, color: "#334155", lineHeight: 16 },
  assigneeCard: { backgroundColor: "#fff", borderRadius: 12, borderWidth: 1, borderColor: UI.border, padding: 14, marginBottom: 12 },
  searchBox: { flexDirection: "row", alignItems: "center", gap: 7, borderRadius: 9, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 10, marginBottom: 10 },
  searchInput: { flex: 1, height: 38, fontSize: 12.5, color: UI.text },
  countRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  resetText: { fontSize: 11.5, fontWeight: "700", color: UI.primary },
  assigneeRow: { borderWidth: 1, borderColor: UI.border, borderRadius: 11, padding: 12, marginTop: 9 },
  assigneeTop: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  assigneeName: { fontSize: 14, fontWeight: "800", color: UI.text },
  assigneeRate: { fontSize: 12.5, fontWeight: "800", color: "#059669" },
  metricGrid: { flexDirection: "row", gap: 7, marginTop: 10 },
  metricBox: { flex: 1, backgroundColor: "#f8fafc", borderRadius: 8, paddingVertical: 7, alignItems: "center" },
  metricLabel: { fontSize: 8.5, fontWeight: "800", letterSpacing: 0.5, color: UI.muted },
  metricValue: { fontSize: 12.5, fontWeight: "800", color: UI.text, marginTop: 2 },
  progressTrack: { height: 5, borderRadius: 3, backgroundColor: "#f1f5f9", overflow: "hidden", marginTop: 10 },
  progressFill: { height: 5, borderRadius: 3, backgroundColor: "#10b981" },
});
