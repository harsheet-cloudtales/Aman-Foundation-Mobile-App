import {
  Badge,
  Button,
  EmptyState,
  ErrorNotice,
  LoadingState,
  PageHeader,
  SelectField,
  Sheet,
  TextField,
  UI,
  statusTone,
} from "@/components/ui/kit";
import { Pagination } from "@/components/ui/Pagination";
import { CompactSelect } from "@/components/ui/CompactSelect";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useAuth } from "@/lib/useAuth";
import { dateInput, errorMessage, formatDate, todayInput } from "@/lib/format";
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  tasksApi,
  type Task,
  type TaskPayload,
  type TaskUser,
} from "@/lib/services/tasks";
import { usePagination } from "@/lib/usePagination";
import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";

const EMPTY_FORM = {
  title: "", description: "", assigneeId: "", plannedDate: todayInput(),
  deadline: dateInput(new Date(Date.now() + 86400000)), priority: "Medium", status: "Pending", timeSlot: "",
};
const SORTS = [
  { label: "Newest first", value: "newest" },
  { label: "Deadline soonest", value: "deadline" },
  { label: "Priority", value: "priority" },
  { label: "Status", value: "status" },
];
const PRIORITY_RANK: Record<string, number> = { Urgent: 0, High: 1, Medium: 2, Low: 3 };
const STATUS_RANK: Record<string, number> = { Pending: 0, "In Progress": 1, Blocked: 2, Completed: 3, Cancelled: 4 };
const SLOT_LABELS: Record<string, string> = { FIRST_HALF: "First half", SECOND_HALF: "Second half" };

export default function TasksScreen() {
  const router = useRouter();
  const { user, can } = useAuth();
  const isAdmin = String(user?.roleName || "").toUpperCase() === "ADMIN";
  const canWrite = can("tasks", "WRITE");

  const views = useMemo(() => {
    if (isAdmin) return [
      { label: "All Tasks", value: "all" }, { label: "My Tasks", value: "mine" }, { label: "Assigned by Me", value: "assigned-by-me" },
    ];
    return [
      { label: "My Tasks", value: "mine" }, { label: "Team Tasks", value: "team" }, { label: "Assigned by Me", value: "assigned-by-me" },
    ];
  }, [isAdmin]);

  const [view, setView] = useState(isAdmin ? "all" : "mine");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [datePicker, setDatePicker] = useState<"from" | "to" | null>(null);
  const [search, setSearch] = useState("");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [assignees, setAssignees] = useState<TaskUser[]>([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try { setTasks((await tasksApi.list(view)).data || []); }
    catch (err) { setError(errorMessage(err, "Could not load tasks.")); }
    finally { setLoading(false); setRefreshing(false); }
  }, [view]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = tasks.filter((task) => {
      if (statusFilter !== "all" && task.status !== statusFilter) return false;
      if (priorityFilter !== "all" && task.priority !== priorityFilter) return false;
      const planned = dateInput(task.plannedDate);
      const deadline = dateInput(task.deadline);
      if (dateFrom && planned < dateFrom && deadline < dateFrom) return false;
      if (dateTo && planned > dateTo && deadline > dateTo) return false;
      if (term && !`${task.title} ${task.description || ""} ${task.assignee?.name || ""} ${task.assignedBy?.name || ""}`.toLowerCase().includes(term)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === "deadline") return new Date(a.deadline || 0).getTime() - new Date(b.deadline || 0).getTime();
      if (sortBy === "priority") return (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9);
      if (sortBy === "status") return (STATUS_RANK[a.status] ?? 9) - (STATUS_RANK[b.status] ?? 9);
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });
  }, [tasks, statusFilter, priorityFilter, dateFrom, dateTo, search, sortBy]);
  const pager = usePagination(filtered, 10);
  const hasFilters = Boolean(search || statusFilter !== "all" || priorityFilter !== "all" || dateFrom || dateTo);
  const stats = {
    total: filtered.length,
    completed: filtered.filter((task) => task.status === "Completed").length,
    pending: filtered.filter((task) => task.status !== "Completed" && task.status !== "Cancelled").length,
    overdue: filtered.filter((task) => task.status !== "Completed" && task.status !== "Cancelled" && task.deadline && new Date(task.deadline) < new Date()).length,
  };

  const clearFilters = () => { setSearch(""); setStatusFilter("all"); setPriorityFilter("all"); setDateFrom(""); setDateTo(""); };
  const openCreate = async () => {
    setForm({ ...EMPTY_FORM, assigneeId: user?.id || "" }); setFormError(null); setFormOpen(true);
    try { setAssignees((await tasksApi.assignable()).data || []); }
    catch (err) { setFormError(errorMessage(err, "Could not load assignable users.")); }
  };
  const submit = async () => {
    if (!form.title.trim()) return setFormError("Task title is required.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.deadline) || !/^\d{4}-\d{2}-\d{2}$/.test(form.plannedDate)) return setFormError("Enter planned date and deadline as YYYY-MM-DD.");
    setSaving(true); setFormError(null);
    try {
      const payload: TaskPayload = { title: form.title.trim(), description: form.description.trim(), plannedDate: form.plannedDate, deadline: form.deadline, priority: form.priority, status: form.status };
      if (form.assigneeId) payload.assigneeId = form.assigneeId;
      if (form.timeSlot) payload.timeSlot = form.timeSlot;
      await tasksApi.create(payload); setFormOpen(false); await load(true);
    } catch (err) { setFormError(errorMessage(err, "Could not create the task.")); }
    finally { setSaving(false); }
  };
  const assigneeOptions = assignees.map((person) => ({ label: person.name || person.email || "User", value: person.id, description: person.role?.displayName || person.role?.name || undefined }));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} colors={[UI.primary]} />}>
      <PageHeader title="Tasks" subtitle="Plan daily work, track assigned tasks and collaborate with your team." right={canWrite ? <Button title="New Task" icon="add" compact onPress={openCreate} /> : undefined} />

      <View style={styles.statsGrid}>
        {[
          { label: "Total", value: stats.total, icon: "checklist", bg: "#f1f5f9", fg: "#334155" },
          { label: "Completed", value: stats.completed, icon: "task-alt", bg: "#d1fae5", fg: "#047857" },
          { label: "Pending", value: stats.pending, icon: "pending-actions", bg: "#fef3c7", fg: "#b45309" },
          { label: "Overdue", value: stats.overdue, icon: "warning-amber", bg: "#ffe4e6", fg: "#be123c" },
        ].map((stat) => (
          <View key={stat.label} style={styles.statCard}>
            <View style={{ flex: 1 }}><Text style={styles.statLabel}>{stat.label}</Text><Text style={styles.statValue}>{stat.value}</Text></View>
            <View style={[styles.statIcon, { backgroundColor: stat.bg }]}><MaterialIcons name={stat.icon as never} size={18} color={stat.fg} /></View>
          </View>
        ))}
      </View>

      <View style={styles.panel}>
        <View style={styles.toolbarTop}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {views.map((item) => (
              <TouchableOpacity key={item.value} onPress={() => { setView(item.value); pager.setCurrentPage(1); }} style={[styles.viewTab, view === item.value && styles.viewTabActive]}>
                <Text style={[styles.viewTabText, view === item.value && { color: "#fff" }]}>{item.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <CompactSelect value={sortBy} options={SORTS} onChange={setSortBy} style={{ width: 142 }} />
        </View>

        <View style={styles.searchRow}>
          <MaterialIcons name="search" size={17} color={UI.muted} />
          <TextInput value={search} onChangeText={(value) => { setSearch(value); pager.setCurrentPage(1); }} placeholder="Search tasks or people..." placeholderTextColor="#94a3b8" style={styles.searchInput} />
        </View>
        <View style={styles.compactFilters}>
          <CompactSelect value={statusFilter} options={[{ label: "All statuses", value: "all" }, ...TASK_STATUSES.map((value) => ({ label: value, value }))]} onChange={(value) => { setStatusFilter(value); pager.setCurrentPage(1); }} style={{ flex: 1 }} />
          <CompactSelect value={priorityFilter} options={[{ label: "All priorities", value: "all" }, ...TASK_PRIORITIES.map((value) => ({ label: value, value }))]} onChange={(value) => { setPriorityFilter(value); pager.setCurrentPage(1); }} style={{ flex: 1 }} />
        </View>
        <View style={styles.dateRow}>
          <TouchableOpacity onPress={() => setDatePicker("from")} style={[styles.dateButton, { flex: 1 }]}>
            <MaterialIcons name="calendar-today" size={13} color={UI.muted} />
            <Text style={[styles.dateButtonText, !dateFrom && { color: "#94a3b8" }]}>{dateFrom || "From"}</Text>
          </TouchableOpacity>
          <Text style={styles.dateTo}>to</Text>
          <TouchableOpacity onPress={() => setDatePicker("to")} style={[styles.dateButton, { flex: 1 }]}>
            <MaterialIcons name="calendar-today" size={13} color={UI.muted} />
            <Text style={[styles.dateButtonText, !dateTo && { color: "#94a3b8" }]}>{dateTo || "To"}</Text>
          </TouchableOpacity>
        </View>
        {datePicker ? (
          <DateTimePicker
            value={new Date(`${(datePicker === "from" ? dateFrom : dateTo) || todayInput()}T12:00:00`)}
            mode="date"
            display="default"
            onChange={(event, selected) => {
              const which = datePicker;
              setDatePicker(null);
              if (event.type === "dismissed" || !selected) return;
              const value = dateInput(selected);
              if (which === "from") setDateFrom(value); else setDateTo(value);
              pager.setCurrentPage(1);
            }}
          />
        ) : null}
        <View style={styles.filterFooter}>
          <Text style={styles.filterHint}>Date range matches tasks planned or due in the range.</Text>
          {hasFilters ? <TouchableOpacity onPress={clearFilters} style={styles.clearButton}><MaterialIcons name="close" size={14} color="#475569" /><Text style={styles.clearText}>Clear</Text></TouchableOpacity> : null}
        </View>

        {error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}
        {loading ? <LoadingState label="Loading tasks..." /> : null}
        {!loading && !error && !filtered.length ? <EmptyState icon="checklist" title={hasFilters ? "No tasks match your filters." : "No tasks found for this view."} /> : null}

        {!loading && pager.pageItems.map((task) => {
          const overdue = task.status !== "Completed" && task.status !== "Cancelled" && task.deadline && new Date(task.deadline) < new Date();
          return (
            <TouchableOpacity key={task.id} onPress={() => router.push(`/task/${task.id}` as never)} style={styles.taskRow} activeOpacity={0.7}>
              <View style={styles.taskMain}>
                <View style={[styles.taskDot, { backgroundColor: task.status === "Completed" ? "#10b981" : overdue ? "#f43f5e" : "#f59e0b" }]} />
                <Text style={[styles.taskTitle, task.status === "Completed" && { color: "#94a3b8", textDecorationLine: "line-through" }]} numberOfLines={2}>{task.title}</Text>
                <Text style={[styles.dueText, overdue && { color: "#e11d48" }]}>{task.deadline ? `Due ${formatDate(task.deadline)}` : `Planned ${formatDate(task.plannedDate)}`}</Text>
              </View>
              <View style={styles.taskMetaRow}>
                <Badge label={task.status} tone={statusTone(task.status)} />
                <Badge label={task.priority} tone={task.priority === "Urgent" || task.priority === "High" ? "red" : task.priority === "Medium" ? "amber" : "slate"} />
                <View style={styles.metaItem}><MaterialIcons name="person" size={12} color={UI.muted} /><Text style={styles.metaText} numberOfLines={1}>{task.assignee?.name || "Unassigned"}</Text></View>
                <View style={styles.metaItem}><MaterialIcons name="attach-file" size={12} color={UI.muted} /><Text style={styles.metaText}>{task.documents?.length || 0}</Text></View>
                <View style={styles.metaItem}><MaterialIcons name="chat-bubble-outline" size={12} color={UI.muted} /><Text style={styles.metaText}>{task.comments?.length || 0}</Text></View>
              </View>
            </TouchableOpacity>
          );
        })}
        {filtered.length > 0 ? <View style={styles.paginationWrap}><Pagination currentPage={pager.currentPage} totalPages={pager.totalPages} totalItems={filtered.length} perPage={10} onPageChange={pager.setCurrentPage} /></View> : null}
      </View>

      <Sheet visible={formOpen} title="New Task" onClose={() => setFormOpen(false)} footer={<><Button title="Cancel" variant="secondary" onPress={() => setFormOpen(false)} style={{ flex: 1 }} /><Button title="Create Task" onPress={submit} loading={saving} style={{ flex: 1 }} /></>}>
        {formError ? <ErrorNotice message={formError} /> : null}
        <TextField label="Title *" value={form.title} onChangeText={(title) => setForm({ ...form, title })} placeholder="What needs to be done?" />
        <TextField label="Description" value={form.description} onChangeText={(description) => setForm({ ...form, description })} placeholder="Add context or expected outcome" multiline />
        <SelectField label="Assign to" value={form.assigneeId} options={assigneeOptions} onChange={(assigneeId) => setForm({ ...form, assigneeId })} placeholder={assignees.length ? "Select assignee" : "Loading assignees..."} />
        <TextField label="Planned date *" value={form.plannedDate} onChangeText={(plannedDate) => setForm({ ...form, plannedDate })} placeholder="YYYY-MM-DD" />
        <TextField label="Deadline *" value={form.deadline} onChangeText={(deadline) => setForm({ ...form, deadline })} placeholder="YYYY-MM-DD" />
        <SelectField label="Priority" value={form.priority} options={TASK_PRIORITIES.map((value) => ({ label: value, value }))} onChange={(priority) => setForm({ ...form, priority })} />
        <SelectField label="Time slot" value={form.timeSlot} options={[{ label: "Any time", value: "" }, { label: "First half", value: "FIRST_HALF" }, { label: "Second half", value: "SECOND_HALF" }]} onChange={(timeSlot) => setForm({ ...form, timeSlot })} />
        <SelectField label="Initial status" value={form.status} options={TASK_STATUSES.map((value) => ({ label: value, value }))} onChange={(status) => setForm({ ...form, status })} />
      </Sheet>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background },
  content: { padding: 16, paddingBottom: 28 },
  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 9, marginBottom: 12 },
  statCard: { width: "48.5%", flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#fff", borderWidth: 1, borderColor: UI.border, borderRadius: 12, padding: 11 },
  statLabel: { fontSize: 9.5, fontWeight: "800", letterSpacing: 0.6, color: UI.muted, textTransform: "uppercase" },
  statValue: { fontSize: 19, fontWeight: "800", color: UI.text, marginTop: 1 },
  statIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  panel: { backgroundColor: "#fff", borderRadius: 12, borderWidth: 1, borderColor: UI.border, padding: 12 },
  toolbarTop: { gap: 8, marginBottom: 4 },
  viewTab: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: "#f1f5f9" },
  viewTabActive: { backgroundColor: UI.primary },
  viewTabText: { fontSize: 11.5, fontWeight: "800", color: "#475569" },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 8, paddingHorizontal: 9, marginBottom: 7, height: 34 },
  searchInput: { flex: 1, fontSize: 11.5, color: UI.text, paddingVertical: 0 },
  compactFilters: { flexDirection: "row", gap: 6, marginBottom: 7 },
  dateRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 5 },
  dateButton: { height: 32, flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 8, paddingHorizontal: 8, backgroundColor: "#fff" },
  dateButtonText: { fontSize: 11.5, fontWeight: "600", color: "#334155" },
  dateTo: { fontSize: 11, color: UI.muted },
  filterFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 4 },
  filterHint: { flex: 1, fontSize: 10.5, color: UI.muted, lineHeight: 15 },
  clearButton: { flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: "#f1f5f9", borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5 },
  clearText: { fontSize: 11, fontWeight: "700", color: "#475569" },
  taskRow: { paddingVertical: 11, borderTopWidth: 1, borderTopColor: "#eef2f6" },
  taskMain: { flexDirection: "row", alignItems: "center", gap: 7 },
  taskDot: { width: 7, height: 7, borderRadius: 4 },
  taskTitle: { flex: 1, fontSize: 13.5, fontWeight: "700", color: UI.text, lineHeight: 18 },
  dueText: { fontSize: 10.5, fontWeight: "700", color: UI.muted, maxWidth: 92, textAlign: "right" },
  taskMetaRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 7, paddingLeft: 14 },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 3 },
  metaText: { fontSize: 10.5, color: UI.muted, maxWidth: 100 },
  paginationWrap: { borderTopWidth: 1, borderTopColor: "#eef2f6", marginTop: 4 },
});
