import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { WebDateField, WebSelectField, WebTextField } from "@/components/ui/FormFields";
import { WebModal } from "@/components/ui/WebModal";
import { UI } from "@/components/ui/kit";
import { errorMessage, formatDate, toIsoDateOnly } from "@/lib/format";
import {
  ACTIVITY_STATUSES,
  ACTIVITY_TONES,
  defaultDateForMonth,
  getCurrentMonthKey,
  initials,
  isActivityOverdue,
  monthLabel,
  shiftMonth,
  typeLabel,
} from "@/lib/livelihood";
import {
  livelihoodApi,
  type ActivityComment,
  type ActivitySummary,
  type LivelihoodType,
  type MonthlyActivity,
  type ProgramComponent,
} from "@/lib/services/livelihood";
import {
  EmptyHint,
  FieldLabel,
  FormError,
  IconButton,
  ModalFooter,
  PillButton,
  SectionCard,
  Tag,
  type ToastTone,
} from "./ui";

interface ActivityForm {
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  componentTypeKey: string;
  status: string;
}

const EMPTY_FORM: ActivityForm = {
  title: "",
  description: "",
  startDate: "",
  endDate: "",
  componentTypeKey: "",
  status: "Pending",
};

export function MonthlyActivityPlan({
  programId,
  components,
  types,
  canManagePlans,
  currentUserId,
  notify,
}: {
  programId: string;
  components: ProgramComponent[];
  types: LivelihoodType[];
  canManagePlans: boolean;
  currentUserId?: string | null;
  notify: (message: string, tone?: ToastTone) => void;
}) {
  const [month, setMonth] = useState(getCurrentMonthKey);
  const [activities, setActivities] = useState<MonthlyActivity[]>([]);
  const [summary, setSummary] = useState<ActivitySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("");
  const [componentFilter, setComponentFilter] = useState("");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentBusy, setCommentBusy] = useState<string | null>(null);
  const [statusBusy, setStatusBusy] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<MonthlyActivity | null>(null);
  const [form, setForm] = useState<ActivityForm>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteActivity, setDeleteActivity] = useState<MonthlyActivity | null>(null);
  const [deleteCommentTarget, setDeleteCommentTarget] = useState<{
    activityId: string;
    comment: ActivityComment;
  } | null>(null);

  const load = useCallback(async () => {
    if (!programId) return;
    setLoading(true);
    setError(null);
    try {
      const response = await livelihoodApi.listActivities(programId, month, componentFilter || undefined);
      setActivities(response.activities);
      setSummary(response.summary);
    } catch (err) {
      setError(errorMessage(err, "Failed to load activities"));
    } finally {
      setLoading(false);
    }
  }, [programId, month, componentFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const visibleActivities = useMemo(() => {
    const query = search.trim().toLowerCase();
    return activities.filter((activity) => {
      if (statusFilter && activity.status !== statusFilter) return false;
      if (!query) return true;
      return (
        (activity.title || "").toLowerCase().includes(query) ||
        (activity.description || "").toLowerCase().includes(query) ||
        (activity.createdBy?.name || "").toLowerCase().includes(query)
      );
    });
  }, [activities, statusFilter, search]);

  const completedPct = summary?.total ? Math.round((summary.completed / summary.total) * 100) : 0;

  const openCreate = () => {
    const start = defaultDateForMonth(month);
    setEditing(null);
    setForm({ ...EMPTY_FORM, startDate: start, endDate: start });
    setFormError(null);
    setShowForm(true);
  };

  const openEdit = (activity: MonthlyActivity) => {
    setEditing(activity);
    setForm({
      title: activity.title || "",
      description: activity.description || "",
      startDate: toIsoDateOnly(activity.startDate),
      endDate: toIsoDateOnly(activity.endDate) || toIsoDateOnly(activity.startDate),
      componentTypeKey: activity.componentTypeKey || "",
      status: activity.status || "Pending",
    });
    setFormError(null);
    setShowForm(true);
  };

  const setField = (field: keyof ActivityForm, value: string) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "startDate" && (!next.endDate || (value && next.endDate < value))) {
        next.endDate = value;
      }
      return next;
    });
  };

  const saveActivity = async () => {
    if (saving) return;
    setFormError(null);
    if (!form.title.trim()) {
      setFormError("Activity title is required");
      return;
    }
    if (!form.startDate) {
      setFormError("Start date is required");
      return;
    }
    if (form.endDate && form.endDate < form.startDate) {
      setFormError("End date cannot be before the start date");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        startDate: form.startDate,
        endDate: form.endDate || form.startDate,
        componentTypeKey: form.componentTypeKey || null,
        status: form.status,
      };
      const saved = editing
        ? await livelihoodApi.updateActivity(programId, editing.id, payload)
        : await livelihoodApi.createActivity(programId, payload);
      notify(editing ? "Activity updated" : "Activity added", "success");
      setShowForm(false);
      setEditing(null);
      const savedMonth = toIsoDateOnly(saved?.startDate).slice(0, 7) || month;
      if (savedMonth !== month) setMonth(savedMonth);
      else await load();
    } catch (err) {
      setFormError(errorMessage(err, "Failed to save activity"));
    } finally {
      setSaving(false);
    }
  };

  const removeActivity = async (activity: MonthlyActivity) => {
    try {
      await livelihoodApi.deleteActivity(programId, activity.id);
      notify("Activity deleted", "success");
      await load();
    } catch (err) {
      notify(errorMessage(err, "Failed to delete activity"), "error");
    }
  };

  const updateStatus = async (activity: MonthlyActivity, status: string) => {
    if (status === activity.status) return;
    setStatusBusy(activity.id);
    try {
      await livelihoodApi.updateActivity(programId, activity.id, { status });
      await load();
    } catch (err) {
      notify(errorMessage(err, "Failed to update status"), "error");
    } finally {
      setStatusBusy(null);
    }
  };

  const postComment = async (activityId: string) => {
    const text = (commentDrafts[activityId] || "").trim();
    if (!text) return;
    setCommentBusy(activityId);
    try {
      const comment = await livelihoodApi.addComment(programId, activityId, text);
      setActivities((prev) =>
        prev.map((activity) =>
          activity.id === activityId
            ? { ...activity, comments: [...(activity.comments || []), comment] }
            : activity,
        ),
      );
      setCommentDrafts((prev) => ({ ...prev, [activityId]: "" }));
    } catch (err) {
      notify(errorMessage(err, "Failed to post comment"), "error");
    } finally {
      setCommentBusy(null);
    }
  };

  const removeComment = async (activityId: string, commentId: string) => {
    try {
      await livelihoodApi.deleteComment(programId, activityId, commentId);
      setActivities((prev) =>
        prev.map((activity) =>
          activity.id === activityId
            ? {
                ...activity,
                comments: (activity.comments || []).filter((comment) => comment.id !== commentId),
              }
            : activity,
        ),
      );
    } catch (err) {
      notify(errorMessage(err, "Failed to delete comment"), "error");
    }
  };

  const statusOptions = [
    { label: "All statuses", value: "" },
    ...ACTIVITY_STATUSES.map((status) => ({ label: status, value: status })),
  ];
  const typeOptions = [
    { label: "No specific activity type", value: "" },
    ...components.map((component) => ({
      label: typeLabel(component.typeKey, types),
      value: component.typeKey,
    })),
  ];

  return (
    <SectionCard>
      <View style={styles.headerTop}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <MaterialIcons name="calendar-month" size={20} color={UI.primary} />
            <Text style={styles.heading}>Monthly Activity Plan</Text>
          </View>
          <Text style={styles.subheading}>
            Pre-plan the month&apos;s work, track completion and discuss progress with the whole program team.
          </Text>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.monthScroller}
        contentContainerStyle={styles.monthRow}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.monthStepper}>
          <TouchableOpacity
            style={styles.monthArrow}
            onPress={() => setMonth((prev) => shiftMonth(prev, -1))}
            accessibilityLabel="Previous month"
          >
            <MaterialIcons name="chevron-left" size={18} color="#3d4945" />
          </TouchableOpacity>
          <Text style={styles.monthText}>{monthLabel(month)}</Text>
          <TouchableOpacity
            style={styles.monthArrow}
            onPress={() => setMonth((prev) => shiftMonth(prev, 1))}
            accessibilityLabel="Next month"
          >
            <MaterialIcons name="chevron-right" size={18} color="#3d4945" />
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          style={styles.thisMonthBtn}
          onPress={() => setMonth(getCurrentMonthKey())}
          activeOpacity={0.75}
        >
          <Text style={styles.thisMonthText}>This month</Text>
        </TouchableOpacity>
      </ScrollView>
      {canManagePlans ? (
        <TouchableOpacity style={styles.addActivityBtn} onPress={openCreate} activeOpacity={0.8}>
          <MaterialIcons name="add" size={14} color="#ffffff" />
          <Text style={styles.addActivityText}>Add Activity</Text>
        </TouchableOpacity>
      ) : null}

      <View style={styles.summaryRow}>
        {[
          { label: "Total planned", value: summary?.total ?? 0, color: UI.text },
          { label: "Completed", value: summary?.completed ?? 0, color: "#047857" },
          { label: "In progress", value: summary?.inProgress ?? 0, color: "#1d4ed8" },
          { label: "Overdue", value: summary?.overdue ?? 0, color: "#be123c" },
        ].map((item) => (
          <View key={item.label} style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>{item.label}</Text>
            <Text style={[styles.summaryValue, { color: item.color }]}>{item.value}</Text>
          </View>
        ))}
      </View>

      {(summary?.total ?? 0) > 0 ? (
        <View style={{ marginTop: 12 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
            <Text style={styles.progressLabel}>Completion progress</Text>
            <Text style={styles.progressLabel}>{completedPct}%</Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${completedPct}%` }]} />
          </View>
        </View>
      ) : null}

      <View style={styles.filters}>
        <WebSelectField
          value={statusFilter}
          options={statusOptions}
          onChange={setStatusFilter}
          searchable={false}
          compact
        />
        {components.length > 1 ? (
          <WebSelectField
            value={componentFilter}
            options={[
              { label: "All activity types", value: "" },
              ...components.map((component) => ({
                label: typeLabel(component.typeKey, types),
                value: component.typeKey,
              })),
            ]}
            onChange={setComponentFilter}
            searchable={false}
            compact
          />
        ) : null}
        <View style={styles.searchRow}>
          <MaterialIcons name="search" size={18} color={UI.muted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search activities..."
            placeholderTextColor="#94a3b8"
            style={styles.searchInput}
            autoCapitalize="none"
          />
        </View>
      </View>

      {loading ? (
        <View style={{ paddingVertical: 22, alignItems: "center" }}>
          <ActivityIndicator color={UI.primary} />
        </View>
      ) : error ? (
        <View style={{ alignItems: "center", paddingVertical: 18 }}>
          <Text style={{ color: "#b91c1c", fontSize: 13, marginBottom: 8 }}>{error}</Text>
          <PillButton label="Retry" variant="secondary" small onPress={() => void load()} />
        </View>
      ) : visibleActivities.length === 0 ? (
        <View>
          <EmptyHint
            icon="event-note"
            text={
              activities.length === 0
                ? `No activities planned for ${monthLabel(month)}.`
                : "No activities match the selected filters."
            }
          />
          {canManagePlans && activities.length === 0 ? (
            <View style={{ alignItems: "center" }}>
              <PillButton label="Plan the first activity" variant="ghost" small onPress={openCreate} />
            </View>
          ) : null}
        </View>
      ) : (
        visibleActivities.map((activity) => {
          const comments = activity.comments || [];
          const expanded = expandedId === activity.id;
          const tone = ACTIVITY_TONES[activity.status] || ACTIVITY_TONES.Pending;
          const overdue = isActivityOverdue(activity);
          const start = toIsoDateOnly(activity.startDate);
          const end = toIsoDateOnly(activity.endDate);
          return (
            <View key={activity.id} style={styles.activityCard}>
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                    <Tag label={activity.status} bg={tone.bg} color={tone.fg} tiny />
                    {overdue ? <Tag label="Overdue" bg="#ffe4e6" color="#be123c" tiny /> : null}
                    {activity.componentTypeKey ? (
                      <Tag label={typeLabel(activity.componentTypeKey, types)} bg="#eef2f7" color="#475569" tiny />
                    ) : null}
                  </View>
                  <Text style={styles.activityTitle}>{activity.title}</Text>
                  {activity.description ? (
                    <Text style={styles.activityDescription}>{activity.description}</Text>
                  ) : null}
                  <Text style={styles.activityMeta}>
                    {start ? formatDate(start) : "—"}
                    {end && end !== start ? ` – ${formatDate(end)}` : ""}
                    {activity.createdBy?.name ? ` · ${activity.createdBy.name}` : ""}
                  </Text>
                </View>
                {canManagePlans ? (
                  <View style={{ flexDirection: "row" }}>
                    <IconButton icon="edit" color="#b45309" onPress={() => openEdit(activity)} accessibilityLabel="Edit activity" />
                    <IconButton
                      icon="delete-outline"
                      color="#b91c1c"
                      onPress={() => setDeleteActivity(activity)}
                      accessibilityLabel="Delete activity"
                    />
                  </View>
                ) : null}
              </View>

              <View style={styles.activityActions}>
                <View style={{ flex: 1, minWidth: 140 }}>
                  <WebSelectField
                    value={activity.status}
                    options={ACTIVITY_STATUSES.map((status) => ({ label: status, value: status }))}
                    onChange={(value) => void updateStatus(activity, value)}
                    searchable={false}
                    compact
                    disabled={statusBusy === activity.id}
                  />
                </View>
                <PillButton
                  label={`Comments (${comments.length})`}
                  icon="chat-bubble-outline"
                  variant="secondary"
                  small
                  onPress={() => setExpandedId((prev) => (prev === activity.id ? null : activity.id))}
                />
              </View>

              {expanded ? (
                <View style={styles.commentsBox}>
                  <Text style={styles.commentsTitle}>Discussion ({comments.length})</Text>
                  {comments.length === 0 ? (
                    <Text style={styles.noComments}>
                      No comments yet. Share an update, blocker or suggestion.
                    </Text>
                  ) : (
                    comments.map((comment) => {
                      const canDelete =
                        canManagePlans || (currentUserId && comment.author?.id === currentUserId);
                      return (
                        <View key={comment.id} style={styles.commentRow}>
                          <View style={styles.avatar}>
                            <Text style={{ fontSize: 10, fontWeight: "800", color: UI.primary }}>
                              {initials(comment.author?.name)}
                            </Text>
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.commentAuthor}>
                              {comment.author?.name || "Unknown"}
                              <Text style={styles.commentDate}>
                                {comment.createdAt ? ` · ${formatDate(comment.createdAt)}` : ""}
                              </Text>
                            </Text>
                            <Text style={styles.commentText}>{comment.text}</Text>
                          </View>
                          {canDelete ? (
                            <IconButton
                              icon="delete-outline"
                              size={16}
                              color="#b91c1c"
                              onPress={() =>
                                setDeleteCommentTarget({ activityId: activity.id, comment })
                              }
                              accessibilityLabel="Delete comment"
                            />
                          ) : null}
                        </View>
                      );
                    })
                  )}
                  <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 7, marginTop: 8 }}>
                    <TextInput
                      value={commentDrafts[activity.id] || ""}
                      onChangeText={(value) =>
                        setCommentDrafts((prev) => ({ ...prev, [activity.id]: value }))
                      }
                      placeholder="Add a comment..."
                      placeholderTextColor="#94a3b8"
                      multiline
                      style={styles.commentInput}
                    />
                    <PillButton
                      label="Post"
                      small
                      loading={commentBusy === activity.id}
                      disabled={commentBusy === activity.id || !(commentDrafts[activity.id] || "").trim()}
                      onPress={() => void postComment(activity.id)}
                    />
                  </View>
                </View>
              ) : null}
            </View>
          );
        })
      )}

      <WebModal
        visible={showForm}
        title={editing ? "Edit Activity" : "Plan Monthly Activity"}
        icon={editing ? "edit" : "add-task"}
        onClose={() => setShowForm(false)}
        footer={
          <ModalFooter>
            <PillButton label="Cancel" variant="secondary" onPress={() => setShowForm(false)} />
            <PillButton
              label={saving ? "Saving..." : editing ? "Save Changes" : "Add Activity"}
              onPress={() => void saveActivity()}
              loading={saving}
              disabled={saving}
            />
          </ModalFooter>
        }
      >
        <FormError message={formError} />
        <FieldLabel label="Activity title" required />
        <WebTextField
          value={form.title}
          onChangeText={(value) => setField("title", value)}
          placeholder="e.g. Field visit and soil testing"
          compact
        />
        <WebDateField
          label="Start date"
          required
          value={form.startDate}
          onChange={(value) => setField("startDate", value)}
          compact
        />
        <WebDateField
          label="End date"
          value={form.endDate}
          min={form.startDate || undefined}
          onChange={(value) => setField("endDate", value)}
          compact
        />
        {typeOptions.length > 1 ? (
          <WebSelectField
            label="Activity type"
            value={form.componentTypeKey}
            options={typeOptions}
            onChange={(value) => setField("componentTypeKey", value)}
            searchable={false}
            compact
          />
        ) : null}
        <WebSelectField
          label="Status"
          value={form.status}
          options={ACTIVITY_STATUSES.map((status) => ({ label: status, value: status }))}
          onChange={(value) => setField("status", value)}
          searchable={false}
          compact
        />
        <WebTextField
          label="Description"
          value={form.description}
          onChangeText={(value) => setField("description", value)}
          placeholder="Optional details..."
          multiline
          compact
        />
      </WebModal>

      <ConfirmDialog
        visible={Boolean(deleteActivity)}
        title="Delete Activity"
        message={`Delete "${deleteActivity?.title || "this activity"}"? Any comments on it will also be removed.`}
        confirmText="Delete"
        onClose={() => setDeleteActivity(null)}
        onConfirm={() => {
          if (deleteActivity) void removeActivity(deleteActivity);
        }}
      />
      <ConfirmDialog
        visible={Boolean(deleteCommentTarget)}
        title="Delete Comment"
        message="Delete this comment permanently?"
        confirmText="Delete"
        onClose={() => setDeleteCommentTarget(null)}
        onConfirm={() => {
          if (deleteCommentTarget) {
            void removeComment(deleteCommentTarget.activityId, deleteCommentTarget.comment.id);
          }
        }}
      />
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  headerTop: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  heading: { fontSize: 16, fontWeight: "800", color: UI.text },
  subheading: { fontSize: 11.5, color: "#64748b", lineHeight: 17, marginTop: 4 },
  monthScroller: { marginTop: 12, marginHorizontal: -2 },
  monthRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 2, paddingRight: 6 },
  monthStepper: {
    flexDirection: "row",
    alignItems: "center",
    height: 34,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.35)",
    borderRadius: 999,
    backgroundColor: "#eef1f2",
  },
  monthArrow: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  monthText: { fontSize: 12, fontWeight: "800", color: UI.text, minWidth: 120, textAlign: "center" },
  thisMonthBtn: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.4)",
    alignItems: "center",
    justifyContent: "center",
  },
  thisMonthText: {
    fontSize: 10.5,
    fontWeight: "800",
    letterSpacing: 0.6,
    color: "#3d4945",
    textTransform: "uppercase",
  },
  addActivityBtn: {
    alignSelf: "flex-start",
    marginTop: 10,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: UI.primary,
    shadowColor: "#006857",
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  addActivityText: { fontSize: 12, fontWeight: "700", color: "#ffffff" },
  summaryRow: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 12 },
  summaryCard: {
    width: "48%",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: "#f8fafc",
  },
  summaryLabel: { fontSize: 9.5, fontWeight: "800", color: "#64748b", textTransform: "uppercase", letterSpacing: 0.5 },
  summaryValue: { fontSize: 19, fontWeight: "800", marginTop: 2 },
  progressLabel: { fontSize: 11, fontWeight: "700", color: "#64748b" },
  progressTrack: { height: 8, borderRadius: 999, backgroundColor: "#e2e8f0", overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 999, backgroundColor: "#10b981" },
  filters: { marginTop: 12, marginBottom: 4 },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 10,
    paddingHorizontal: 10,
    marginBottom: 12,
  },
  searchInput: { flex: 1, height: 38, fontSize: 13, color: UI.text },
  activityCard: {
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 12,
    padding: 12,
    marginTop: 9,
    backgroundColor: "#fbfdfc",
  },
  activityTitle: { fontSize: 14.5, fontWeight: "800", color: UI.text, marginTop: 6 },
  activityDescription: { fontSize: 12.5, color: "#475569", lineHeight: 18, marginTop: 3 },
  activityMeta: { fontSize: 11.5, color: "#64748b", marginTop: 5 },
  activityActions: { flexDirection: "row", alignItems: "flex-end", gap: 8, marginTop: 4 },
  commentsBox: {
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    marginTop: 10,
    paddingTop: 10,
  },
  commentsTitle: { fontSize: 11, fontWeight: "800", color: "#64748b", textTransform: "uppercase", letterSpacing: 0.5 },
  noComments: { fontSize: 12, color: "#64748b", fontStyle: "italic", marginTop: 6 },
  commentRow: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: 8 },
  avatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#e6f2ef",
    alignItems: "center",
    justifyContent: "center",
  },
  commentAuthor: { fontSize: 12, fontWeight: "700", color: UI.text },
  commentDate: { fontSize: 11, fontWeight: "400", color: "#64748b" },
  commentText: { fontSize: 12.5, color: "#334155", lineHeight: 18, marginTop: 2 },
  commentInput: {
    flex: 1,
    minHeight: 38,
    maxHeight: 90,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 10,
    backgroundColor: "#fff",
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: UI.text,
  },
});
