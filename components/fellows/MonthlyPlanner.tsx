import { TaskFormFields, type TaskFormState } from "@/components/tasks/TaskFormFields";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { WebModal } from "@/components/ui/WebModal";
import { useToast } from "@/context/ToastContext";
import { api } from "@/lib/api";
import { dateInput, errorMessage, formatDate } from "@/lib/format";
import {
  TASK_TIME_SLOT_COLORS,
  TASK_TIME_SLOT_LABELS,
  TASK_TITLE_MAX_CHARS,
  TASK_TITLE_MAX_WORDS,
  canDeleteTaskRecord,
  countTaskTitleWords,
  defaultTaskTimeSlot,
  normalizeTaskTimeSlot,
  validateTaskDeadline,
  validateTaskTitle,
} from "@/lib/tasks";
import { getISTDateKey } from "@/lib/time";
import { useAuth } from "@/lib/useAuth";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const PRIORITY_STYLES: Record<string, { bg: string; fg: string }> = {
  Low: { bg: "#f1f5f9", fg: "#475569" },
  Medium: { bg: "#eff6ff", fg: "#1d4ed8" },
  High: { bg: "#fef3c7", fg: "#92400e" },
  Urgent: { bg: "#ffe4e6", fg: "#9f1239" },
};

const KPI_CARDS = [
  {
    key: "pending",
    label: "Pending",
    icon: "pending-actions",
    tone: { bg: "#fef3c7", fg: "#b45309" },
  },
  {
    key: "completed",
    label: "Completed",
    icon: "task-alt",
    tone: { bg: "#d1fae5", fg: "#047857" },
  },
  {
    key: "overdue",
    label: "Overdue",
    icon: "warning",
    tone: { bg: "#ffe4e6", fg: "#be123c" },
  },
  {
    key: "total",
    label: "Total",
    icon: "checklist",
    tone: { bg: "#f1f5f9", fg: "#334155" },
  },
] as const;

function createEmptyTaskForm(plannedDate = getISTDateKey()): TaskFormState {
  return {
    title: "",
    description: "",
    priority: "Medium",
    timeSlot: defaultTaskTimeSlot(),
    plannedDate,
    deadline: "",
  };
}

export function MonthlyPlanner({
  fellowId = null,
  userId = null,
  title = "Monthly Planner",
  canEdit = true,
}: {
  fellowId?: string | null;
  userId?: string | null;
  title?: string;
  canEdit?: boolean;
}) {
  const { user } = useAuth();
  const toast = useToast();
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [showDayModal, setShowDayModal] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedDate, setSelectedDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<TaskFormState>(() => createEmptyTaskForm(getISTDateKey()));
  const [deleteTarget, setDeleteTarget] = useState<any>(null);

  const taskEndpoint = fellowId
    ? `/api/fellows/${fellowId}/tasks`
    : userId
      ? `/api/program-managers/${userId}/tasks`
      : null;

  const canDelete = (task: any) =>
    canDeleteTaskRecord(
      {
        id: user?.id,
        roleName: user?.roleName || (user as any)?.role?.name || "",
      },
      {
        assignedById: task.assignedBy?.id || task.assignedById || null,
        assigneeId: task.assignee?.id || task.assigneeId || null,
      },
    );

  const fetchTasks = useCallback(async () => {
    if (!taskEndpoint) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError("");
    try {
      const year = currentDate.getFullYear();
      const month = String(currentDate.getMonth() + 1).padStart(2, "0");
      const response = await api.get<{ success: boolean; data: any[] }>(
        `${taskEndpoint}?month=${year}-${month}`,
      );
      if (response.success) {
        setTasks(response.data || []);
      } else {
        setTasks([]);
        setLoadError("Could not load planner tasks.");
      }
    } catch (err) {
      console.error("Failed to load planner tasks:", err);
      setTasks([]);
      setLoadError(errorMessage(err, "Could not load planner tasks."));
    } finally {
      setLoading(false);
    }
  }, [taskEndpoint, currentDate]);

  useEffect(() => {
    if (!taskEndpoint) {
      setLoading(false);
      return;
    }
    void fetchTasks();
  }, [taskEndpoint, fetchTasks]);

  const moveMonth = (offset: number) => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + offset, 1));
  };

  const goToToday = () => setCurrentDate(new Date());

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDay = new Date(year, month, 1).getDay();
  const todayKey = dateInput(new Date());

  const days = useMemo(() => {
    const result: (Date | null)[] = [];
    for (let i = 0; i < firstDay; i += 1) result.push(null);
    for (let i = 1; i <= daysInMonth; i += 1) result.push(new Date(year, month, i));
    return result;
  }, [firstDay, daysInMonth, year, month]);

  const tasksByDay = useMemo(() => {
    const map = new Map<string, any[]>();
    tasks.forEach((task) => {
      if (!task.plannedDate) return;
      const parsed = new Date(task.plannedDate);
      if (Number.isNaN(parsed.getTime())) return;
      const key = dateInput(parsed);
      const bucket = map.get(key);
      if (bucket) bucket.push(task);
      else map.set(key, [task]);
    });
    return map;
  }, [tasks]);

  const summary = useMemo(() => {
    const now = new Date();
    let completed = 0;
    let cancelled = 0;
    let overdue = 0;
    tasks.forEach((task) => {
      if (task.status === "Completed") completed += 1;
      else if (task.status === "Cancelled") cancelled += 1;
      else if (task.deadline && new Date(task.deadline) < now) overdue += 1;
    });
    return {
      total: tasks.length,
      completed,
      pending: tasks.length - completed - cancelled,
      overdue,
    };
  }, [tasks]);

  const selectedDayTasks = tasksByDay.get(selectedDate) || [];

  const handleDayClick = (date: Date | null) => {
    if (!date) return;
    const key = dateInput(date);
    setSelectedDate(key);
    setForm(createEmptyTaskForm(key));
    setShowDayModal(true);
    setShowAddModal(false);
  };

  const handleAddTask = async () => {
    if (!taskEndpoint || !canEdit || saving) return;
    const titleError = validateTaskTitle(form.title, { required: true });
    if (titleError) {
      toast.error(titleError);
      return;
    }
    const dateError = validateTaskDeadline(form.plannedDate || selectedDate, form.deadline);
    if (dateError) {
      toast.error(dateError);
      return;
    }

    setSaving(true);
    try {
      const response = await api.post<{ success: boolean; data: any }>(taskEndpoint, {
        title: form.title.trim(),
        description: form.description.trim(),
        plannedDate: form.plannedDate || selectedDate,
        deadline: form.deadline || null,
        priority: form.priority,
        timeSlot: form.timeSlot,
        isPlanned: true,
      });
      if (response.success === false || !response.data) {
        throw new Error("Failed to add task");
      }
      setTasks((prev) => [...prev, response.data]);
      setShowAddModal(false);
      setShowDayModal(true);
      setForm(createEmptyTaskForm(selectedDate));
      toast.success("Task added");
    } catch (err) {
      toast.error(errorMessage(err, "Failed to add task"));
    } finally {
      setSaving(false);
    }
  };

  const toggleTaskStatus = async (task: any) => {
    if (!canEdit) return;
    const newStatus = task.status === "Completed" ? "Pending" : "Completed";
    const completionDate = newStatus === "Completed" ? new Date().toISOString() : null;
    const previousTasks = tasks;

    setTasks((prev) =>
      prev.map((item) =>
        item.id === task.id ? { ...item, status: newStatus, completionDate } : item,
      ),
    );

    try {
      const response = await api.patch<{ success: boolean; data?: any }>(
        `/api/tasks/${task.id}`,
        { status: newStatus },
      );
      if (response.success === false) throw new Error("Failed to update task");
      setTasks((prev) =>
        prev.map((item) =>
          item.id === task.id
            ? { ...item, completionDate: response.data?.completionDate ?? completionDate }
            : item,
        ),
      );
    } catch (err) {
      console.error("Failed to update task status:", err);
      setTasks(previousTasks);
      toast.error("Could not update task");
    }
  };

  const deleteTask = async (task: any) => {
    if (!task) return;
    try {
      const response = await api.del<{ success: boolean }>(`/api/tasks/${task.id}`);
      if (response.success === false) throw new Error("Failed to delete task");
      setTasks((prev) => prev.filter((item) => item.id !== task.id));
      toast.success("Task deleted");
    } catch (err) {
      console.error("Failed to delete task:", err);
      toast.error(errorMessage(err, "Failed to delete task"));
    }
  };

  const getIsSunday = (dateStr: string) => {
    if (!dateStr) return false;
    const [y, m, d] = dateStr.split("-").map(Number);
    return new Date(y, m - 1, d).getDay() === 0;
  };

  const monthLabel = currentDate.toLocaleString("default", {
    month: "long",
    year: "numeric",
  });
  const words = countTaskTitleWords(form.title);
  const titleOverLimit = form.title.length > TASK_TITLE_MAX_CHARS || words > TASK_TITLE_MAX_WORDS;
  const titleError = titleOverLimit ? validateTaskTitle(form.title) : null;

  return (
    <View style={styles.card}>
      <View style={{ gap: 10 }}>
        <View>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.caption}>Tap a day to view or add planned tasks.</Text>
        </View>
        <View style={styles.monthNav}>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => moveMonth(-1)}
            style={styles.arrow}
            accessibilityLabel="Previous month"
          >
            <MaterialIcons name="chevron-left" size={20} color="#3d4945" />
          </TouchableOpacity>
          <Text style={styles.monthLabel}>{monthLabel}</Text>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => moveMonth(1)}
            style={styles.arrow}
            accessibilityLabel="Next month"
          >
            <MaterialIcons name="chevron-right" size={20} color="#3d4945" />
          </TouchableOpacity>
          <TouchableOpacity activeOpacity={0.75} onPress={goToToday} style={styles.todayButton}>
            <Text style={styles.todayText}>Today</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.kpiGrid}>
        {KPI_CARDS.map((card) => (
          <View key={card.key} style={styles.kpiCard}>
            <View style={{ minWidth: 0, flex: 1 }}>
              <Text style={styles.kpiLabel} numberOfLines={1}>
                {card.label.toUpperCase()}
              </Text>
              <Text style={styles.kpiValue}>{summary[card.key]}</Text>
            </View>
            <View style={[styles.kpiIcon, { backgroundColor: card.tone.bg }]}>
              <MaterialIcons
                name={card.icon as never}
                size={16}
                color={card.tone.fg}
              />
            </View>
          </View>
        ))}
      </View>

      {loadError ? (
        <View style={styles.loadErrorBox}>
          <MaterialIcons name="error-outline" size={16} color="#ba1a1a" />
          <Text style={styles.loadErrorText}>{loadError}</Text>
        </View>
      ) : null}

      {loading ? (
        <Text style={styles.loadingText}>Loading tasks...</Text>
      ) : (
        <View style={{ marginTop: 12 }}>
          <View style={styles.weekRow}>
            {WEEKDAYS.map((day) => (
              <Text key={day} style={styles.weekDay}>
                {day.toUpperCase()}
              </Text>
            ))}
          </View>

          <View style={styles.daysGrid}>
            {days.map((date, index) => {
              if (!date) {
                return (
                  <View key={`empty-${index}`} style={styles.dayCellWrap}>
                    <View style={styles.dayEmptyCell} />
                  </View>
                );
              }

              const dateKey = dateInput(date);
              const dayTasks = tasksByDay.get(dateKey) || [];
              const completedCount = dayTasks.filter(
                (task) => task.status === "Completed",
              ).length;
              const pendingCount = dayTasks.filter(
                (task) => task.status !== "Completed" && task.status !== "Cancelled",
              ).length;
              const isToday = dateKey === todayKey;
              const isSunday = date.getDay() === 0;

              return (
                <TouchableOpacity
                  key={dateKey}
                  activeOpacity={0.75}
                  onPress={() => handleDayClick(date)}
                  style={styles.dayCellWrap}
                  accessibilityLabel={`Tasks for ${formatDate(dateKey)}`}
                >
                  <View
                    style={[
                      styles.dayCell,
                      isToday && styles.dayCellToday,
                      !isToday && isSunday && styles.dayCellSunday,
                    ]}
                  >
                    <View style={styles.dayHeaderRow}>
                      <View style={[styles.dayNumber, isToday && styles.dayNumberToday]}>
                        <Text style={[styles.dayNumberText, isToday && { color: "#ffffff" }]}>
                          {date.getDate()}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.dayCounts}>
                      {dayTasks.length > 0 ? (
                        <View style={styles.compactCountsRow}>
                          {pendingCount > 0 ? (
                            <Text style={styles.pendingCountText}>{pendingCount}P</Text>
                          ) : null}
                          {completedCount > 0 ? (
                            <Text style={styles.completedCountText}>{completedCount}C</Text>
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      {showDayModal ? (
        <WebModal
          visible
          title={`Tasks for ${formatDate(selectedDate)}`}
          subtitle={`${selectedDayTasks.length} task${selectedDayTasks.length === 1 ? "" : "s"} planned`}
          icon="calendar-month"
          onClose={() => setShowDayModal(false)}
          footer={
            !canEdit ? (
              <Text style={styles.footerNotice}>
                You can view this planner but cannot change its tasks.
              </Text>
            ) : getIsSunday(selectedDate) ? (
              <Text style={styles.footerNotice}>
                Task addition is disabled on Sunday (weekend/holiday).
              </Text>
            ) : (
              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.primaryButton}
                onPress={() => {
                  setShowDayModal(false);
                  setShowAddModal(true);
                }}
              >
                <MaterialIcons name="add" size={18} color="#ffffff" />
                <Text style={styles.primaryButtonText}>Add Task</Text>
              </TouchableOpacity>
            )
          }
        >
          <View style={{ gap: 8 }}>
            {selectedDayTasks.length === 0 ? (
              <Text style={styles.dayEmptyText}>No tasks planned for this day.</Text>
            ) : (
              selectedDayTasks.map((task) => {
                const slot = normalizeTaskTimeSlot(task.timeSlot);
                const priorityStyle = PRIORITY_STYLES[task.priority] || PRIORITY_STYLES.Medium;
                const slotColor = TASK_TIME_SLOT_COLORS[slot];
                const isCompleted = task.status === "Completed";
                return (
                  <View key={task.id} style={styles.taskCard}>
                    <TouchableOpacity
                      disabled={!canEdit}
                      onPress={() => void toggleTaskStatus(task)}
                      style={[
                        styles.checkbox,
                        isCompleted && styles.checkboxChecked,
                        !canEdit && { opacity: 0.6 },
                      ]}
                      accessibilityLabel={`Mark ${task.title} as ${isCompleted ? "pending" : "completed"}`}
                    >
                      {isCompleted ? (
                        <MaterialIcons name="check" size={12} color="#ffffff" />
                      ) : null}
                    </TouchableOpacity>

                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.taskTitle, isCompleted && styles.taskTitleCompleted]}>
                        {task.title}
                      </Text>
                      <View style={styles.taskBadgeRow}>
                        <View
                          style={[styles.badge, { backgroundColor: priorityStyle.bg }]}
                        >
                          <Text style={[styles.badgeText, { color: priorityStyle.fg }]}>
                            {(task.priority || "Medium").toUpperCase()}
                          </Text>
                        </View>
                        <View
                          style={[styles.badge, { backgroundColor: slotColor.bg }]}
                        >
                          <Text style={[styles.badgeText, { color: slotColor.fg }]}>
                            {TASK_TIME_SLOT_LABELS[slot].toUpperCase()}
                          </Text>
                        </View>
                      </View>
                      {task.description ? (
                        <Text style={styles.taskDescription}>{task.description}</Text>
                      ) : null}
                      {isCompleted && task.completionDate ? (
                        <Text style={styles.completedOn}>
                          Completed on {formatDate(task.completionDate)}
                        </Text>
                      ) : null}
                    </View>

                    {canEdit && canDelete(task) ? (
                      <TouchableOpacity
                        onPress={() => setDeleteTarget(task)}
                        style={styles.deleteButton}
                        accessibilityLabel={`Delete ${task.title}`}
                      >
                        <MaterialIcons name="delete" size={18} color="#fb7185" />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                );
              })
            )}
          </View>
        </WebModal>
      ) : null}

      {showAddModal ? (
        <WebModal
          visible
          title="Add Task"
          subtitle={form.plannedDate ? `Planned for ${formatDate(form.plannedDate)}` : undefined}
          icon="add-task"
          onClose={() => {
            if (!saving) {
              setShowAddModal(false);
              setShowDayModal(true);
            }
          }}
          footer={
            <View style={{ gap: 8 }}>
              <TouchableOpacity
                activeOpacity={0.8}
                disabled={saving || titleOverLimit || Boolean(titleError)}
                onPress={() => void handleAddTask()}
                style={[
                  styles.primaryButton,
                  (saving || titleOverLimit || Boolean(titleError)) && { opacity: 0.6 },
                ]}
              >
                {saving ? <ActivityIndicator size="small" color="#ffffff" /> : null}
                <Text style={styles.primaryButtonText}>
                  {saving ? "Saving..." : "Save Task"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.75}
                disabled={saving}
                onPress={() => {
                  setShowAddModal(false);
                  setShowDayModal(true);
                }}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          }
        >
          <TaskFormFields form={form} setForm={setForm} titleLabel="Task Title" />
        </WebModal>
      ) : null}

      <ConfirmDialog
        visible={Boolean(deleteTarget)}
        title="Delete Task"
        message={`Delete "${deleteTarget?.title || ""}" permanently? This cannot be undone.`}
        confirmText="Delete"
        cancelText="Cancel"
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          const task = deleteTarget;
          if (task) void deleteTask(task);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    padding: 12,
    marginBottom: 12,
    shadowColor: "#191c1d",
    shadowOpacity: 0.05,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  title: { fontSize: 18, lineHeight: 24, fontWeight: "700", color: "#191c1d" },
  caption: { fontSize: 11, lineHeight: 15, color: "#3d4945", marginTop: 2 },
  loadErrorBox: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(186,26,26,0.25)",
    backgroundColor: "rgba(186,26,26,0.06)",
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  loadErrorText: { flex: 1, fontSize: 12, lineHeight: 17, color: "#93000a" },
  monthNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  arrow: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  monthLabel: {
    minWidth: 120,
    textAlign: "center",
    fontSize: 14,
    fontWeight: "700",
    color: "#191c1d",
  },
  todayButton: {
    backgroundColor: "#edeeef",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  todayText: { fontSize: 11, fontWeight: "700", color: "#3d4945" },
  kpiGrid: {
    marginTop: 12,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  kpiCard: {
    flexBasis: "45%",
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.3)",
    backgroundColor: "rgba(243,244,245,0.4)",
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  kpiLabel: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 0.5,
    color: "#3d4945",
  },
  kpiValue: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: "700",
    color: "#191c1d",
  },
  kpiIcon: {
    width: 28,
    height: 28,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: {
    paddingVertical: 64,
    textAlign: "center",
    fontSize: 14,
    color: "#3d4945",
  },
  weekRow: { flexDirection: "row" },
  weekDay: {
    flex: 1,
    textAlign: "center",
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 0.8,
    color: "#3d4945",
    paddingVertical: 4,
  },
  daysGrid: { flexDirection: "row", flexWrap: "wrap" },
  dayCellWrap: { width: "14.2857%", padding: 2 },
  dayEmptyCell: {
    minHeight: 64,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "transparent",
  },
  dayCell: {
    minHeight: 64,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.3)",
    padding: 4,
    backgroundColor: "#ffffff",
  },
  dayCellToday: {
    borderColor: "rgba(0,104,87,0.6)",
    backgroundColor: "rgba(0,104,87,0.05)",
  },
  dayCellSunday: { backgroundColor: "rgba(243,244,245,0.4)" },
  dayHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 2,
  },
  dayNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  dayNumberToday: { backgroundColor: "#006857" },
  dayNumberText: { fontSize: 12, fontWeight: "700", color: "#191c1d" },
  dayCounts: {
    marginTop: 4,
    flex: 1,
    justifyContent: "flex-start",
  },
  compactCountsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  pendingCountText: { fontSize: 11, fontWeight: "700", color: "#e11d48" },
  completedCountText: { fontSize: 11, fontWeight: "700", color: "#059669" },
  footerNotice: {
    textAlign: "center",
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "600",
    color: "#3d4945",
  },
  dayEmptyText: {
    paddingVertical: 16,
    textAlign: "center",
    fontSize: 14,
    color: "#3d4945",
  },
  taskCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.4)",
    backgroundColor: "rgba(243,244,245,0.5)",
    padding: 10,
  },
  checkbox: {
    width: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: "#bccac4",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
    backgroundColor: "#ffffff",
  },
  checkboxChecked: { backgroundColor: "#006857", borderColor: "#006857" },
  taskTitle: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
    color: "#191c1d",
  },
  taskTitleCompleted: {
    fontWeight: "400",
    color: "#3d4945",
    textDecorationLine: "line-through",
  },
  taskBadgeRow: {
    marginTop: 4,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  badge: { borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  badgeText: { fontSize: 11, lineHeight: 14, fontWeight: "700", letterSpacing: 0.2 },
  taskDescription: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 17,
    color: "#3d4945",
  },
  completedOn: {
    marginTop: 4,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "500",
    color: "#059669",
  },
  deleteButton: { padding: 4, flexShrink: 0 },
  primaryButton: {
    height: 40,
    borderRadius: 999,
    backgroundColor: "#006857",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 16,
  },
  primaryButtonText: { color: "#ffffff", fontSize: 12, fontWeight: "700" },
  secondaryButton: {
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#bccac4",
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  secondaryButtonText: { color: "#191c1d", fontSize: 12, fontWeight: "700" },
});
