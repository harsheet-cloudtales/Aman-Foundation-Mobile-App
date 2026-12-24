import { WebDateField, WebSelectField, WebTextField } from "@/components/ui/FormFields";
import { WebModal } from "@/components/ui/WebModal";
import { ErrorNotice, LoadingState } from "@/components/ui/kit";
import { useToast } from "@/context/ToastContext";
import { api, ApiError } from "@/lib/api";
import { errorMessage, formatDate, toIsoDateOnly } from "@/lib/format";
import {
  DEFAULT_CHECK_IN_TYPE,
  PROMISE_STATUSES,
  TEAM_CHECK_IN_TYPES,
  canRoleHaveTeamCheckIn,
  checkInTypeLabel,
} from "@/lib/profileTabs";
import { formatRoleLabel } from "@/lib/roles";
import { getISTDateKey } from "@/lib/time";
import { useAuth } from "@/lib/useAuth";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

const STATUS_STYLES: Record<string, { bg: string; fg: string }> = {
  Pending: { bg: "#fef3c7", fg: "#92400e" },
  "In Progress": { bg: "#dbeafe", fg: "#1e40af" },
  Completed: { bg: "#d1fae5", fg: "#065f46" },
  Blocked: { bg: "#ffe4e6", fg: "#9f1239" },
  Cancelled: { bg: "#f1f5f9", fg: "#475569" },
};

function formatDateTimeShort(value: unknown): string {
  if (!value) return "—";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return "—";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${formatDate(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function ViewField({ label, value, hint }: { label: string; value?: string | null; hint?: string }) {
  return (
    <View>
      <Text style={styles.viewFieldLabel}>{label.toUpperCase()}</Text>
      <Text style={[styles.viewFieldValue, !value && styles.viewFieldEmpty]}>
        {value || "—"}
      </Text>
      {hint ? <Text style={styles.viewFieldHint}>{hint}</Text> : null}
    </View>
  );
}

function ViewSection({
  title,
  icon,
  children,
}: {
  title: string;
  icon: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.viewSection}>
      <View style={styles.viewSectionHeader}>
        <MaterialIcons name={icon as never} size={20} color="#006857" />
        <Text style={styles.viewSectionTitle}>{title}</Text>
      </View>
      <View style={{ gap: 12 }}>{children}</View>
    </View>
  );
}

function FormSection({
  title,
  icon,
  hint,
  children,
}: {
  title: string;
  icon: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.formSection}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
        <MaterialIcons name={icon as never} size={20} color="#006857" style={{ marginTop: 1 }} />
        <View style={{ flex: 1 }}>
          <Text style={styles.formSectionTitle}>{title}</Text>
          {hint ? <Text style={styles.formSectionHint}>{hint}</Text> : null}
        </View>
      </View>
      <View style={{ gap: 12 }}>{children}</View>
    </View>
  );
}

function ReadOnlyBox({ label, value }: { label: string; value?: string }) {
  return (
    <View>
      <Text style={styles.formLabel}>{label.toUpperCase()}</Text>
      <View style={styles.readOnlyBox}>
        <Text style={styles.readOnlyText}>{value || "—"}</Text>
      </View>
    </View>
  );
}

function getApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) return error.message || fallback;
  return fallback;
}

function TeamCheckInFormModal({
  checkIn,
  memberName,
  memberRole,
  canEditManagerFields,
  isOwner,
  onClose,
  onSaved,
}: {
  checkIn: any | null;
  memberName: string;
  memberRole: any;
  canEditManagerFields: boolean;
  isOwner: boolean;
  onClose: () => void;
  onSaved: (data: any) => void;
}) {
  const toast = useToast();
  const isNew = !checkIn;
  const [form, setForm] = useState({
    areaOfWork: checkIn?.areaOfWork || "",
    checkInType: checkIn?.checkInType || DEFAULT_CHECK_IN_TYPE,
    topPriorities: checkIn?.topPriorities || "",
    keyUpdates: checkIn?.keyUpdates || "",
    toDiscussToday: checkIn?.toDiscussToday || "",
    memberReflection: checkIn?.memberReflection || "",
    managerNotes: checkIn?.managerNotes || "",
    challenges: checkIn?.challenges || "",
    directorInputs: checkIn?.directorInputs || "",
  });
  const [promises, setPromises] = useState<
    { actionItem: string; owner: string; deadline: string; status: string }[]
  >(() =>
    (checkIn?.promises || []).map((promise: any) => ({
      actionItem: promise.actionItem || "",
      owner: promise.owner || "",
      deadline: promise.deadline ? toIsoDateOnly(promise.deadline) : "",
      status: promise.status || "Pending",
    })),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const setField = (key: string, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const updatePromise = (index: number, key: string, value: string) => {
    setPromises((prev) =>
      prev.map((promise, i) => (i === index ? { ...promise, [key]: value } : promise)),
    );
  };

  const removePromise = (index: number) => {
    Alert.alert("Remove Action Item", "Remove this action item from the check-in?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => setPromises((prev) => prev.filter((_, i) => i !== index)),
      },
    ]);
  };

  const dateLabel = formatDate(checkIn?.date ? toIsoDateOnly(checkIn.date) : getISTDateKey());

  const handleSubmit = async () => {
    if (!form.areaOfWork.trim()) {
      setFormError("Area of work is required.");
      return;
    }
    setFormError(null);
    setSaving(true);
    setError("");
    try {
      const payload: Record<string, any> = {
        checkInType: form.checkInType,
        areaOfWork: form.areaOfWork,
        topPriorities: form.topPriorities,
        keyUpdates: form.keyUpdates,
        toDiscussToday: form.toDiscussToday,
        memberReflection: form.memberReflection,
        challenges: form.challenges,
        promises: promises.map((promise) => ({
          actionItem: promise.actionItem,
          owner: promise.owner,
          deadline: promise.deadline,
          status: promise.status,
        })),
      };
      if (canEditManagerFields) {
        payload.managerNotes = form.managerNotes;
        payload.directorInputs = form.directorInputs;
      }
      const response = isNew
        ? await api.post<{ success?: boolean; data?: any }>("/api/team-check-ins", payload)
        : await api.patch<{ success?: boolean; data?: any }>(
            `/api/team-check-ins/${checkIn.id}`,
            payload,
          );
      toast.success(isNew ? "Team Check-In submitted." : "Team Check-In updated.");
      onSaved?.(response?.data);
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not save the Team Check-In."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <WebModal
      visible
      title={isNew ? "New Team Check-In" : "Edit Team Check-In"}
      subtitle={
        isOwner
          ? "Fill in your update for this check-in."
          : "Review the update and add your notes."
      }
      onClose={onClose}
      maxHeightRatio={0.94}
      footer={
        <View style={{ gap: 8 }}>
          {formError ? <ErrorNotice message={formError} /> : null}
          <TouchableOpacity
            activeOpacity={0.8}
            disabled={saving}
            onPress={() => void handleSubmit()}
            style={[styles.primaryButton, saving && { opacity: 0.6 }]}
          >
            <Text style={styles.primaryButtonText}>
              {saving ? "Saving..." : isNew ? "Submit Check-In" : "Save Changes"}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={onClose}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      }
    >
      <View style={{ gap: 16 }}>
        <FormSection title="Team Member Details" icon="badge">
          <View style={{ gap: 12 }}>
            <ReadOnlyBox label="Name" value={memberName} />
            <ReadOnlyBox label="Role" value={formatRoleLabel(memberRole)} />
            <ReadOnlyBox label="Date" value={dateLabel} />
            <WebSelectField
              compact
              label="Check-In Type"
              value={form.checkInType}
              options={TEAM_CHECK_IN_TYPES.map((type) => ({
                value: type.value,
                label: type.label,
              }))}
              onChange={(value) => setField("checkInType", value)}
              searchable={false}
            />
            <WebTextField
              compact
              label="Area of Work"
              required
              value={form.areaOfWork}
              onChangeText={(value) => setField("areaOfWork", value)}
              placeholder="e.g. Education program — 3 schools"
            />
          </View>
        </FormSection>

        <FormSection
          title="Update & Agenda"
          icon="event-note"
          hint="Usually filled by the team member; the reporting manager or Executive Director may also edit."
        >
          <WebTextField
            compact
            label="Top Priorities"
            value={form.topPriorities}
            onChangeText={(value) => setField("topPriorities", value)}
            multiline
            placeholder="What are the 1-3 main things you are focused on right now?"
          />
          <WebTextField
            compact
            label="Key Updates"
            value={form.keyUpdates}
            onChangeText={(value) => setField("keyUpdates", value)}
            multiline
            placeholder="Brief progress report since last meeting"
          />
          <WebTextField
            compact
            label="To Discuss Today"
            value={form.toDiscussToday}
            onChangeText={(value) => setField("toDiscussToday", value)}
            multiline
            placeholder="Specific topics brought to this meeting"
          />
        </FormSection>

        <FormSection title="Reflections" icon="psychology">
          <WebTextField
            compact
            label="Team Member's Reflection"
            value={form.memberReflection}
            onChangeText={(value) => setField("memberReflection", value)}
            multiline
            placeholder="Your perspective on the work, challenges, or Aman values"
          />
          <WebTextField
            compact
            label="Director's / Manager's Notes & Feedback"
            value={form.managerNotes}
            onChangeText={(value) => setField("managerNotes", value)}
            multiline
            editable={canEditManagerFields}
            placeholder="Observation and guidance"
            hint={
              canEditManagerFields
                ? undefined
                : "Only the Executive Director or your reporting manager can fill this."
            }
          />
        </FormSection>

        <FormSection title="Support Needed" icon="support-agent">
          <WebTextField
            compact
            label="Challenges"
            value={form.challenges}
            onChangeText={(value) => setField("challenges", value)}
            multiline
            placeholder="What is slowing down the work"
          />
          <WebTextField
            compact
            label="Director's Inputs"
            value={form.directorInputs}
            onChangeText={(value) => setField("directorInputs", value)}
            multiline
            editable={canEditManagerFields}
            placeholder="Specific decisions, resources, or connections needed from the Director"
            hint={
              canEditManagerFields
                ? undefined
                : "Only the Executive Director or your reporting manager can fill this."
            }
          />
        </FormSection>

        <FormSection
          title="Promise Tracker"
          icon="checklist"
          hint="Action items agreed in this check-in."
        >
          {promises.length === 0 ? (
            <Text style={styles.mutedText}>No action items yet.</Text>
          ) : (
            <View style={styles.promisesBox}>
              {promises.map((promise, index) => (
                <View
                  key={`promise-${index}`}
                  style={[
                    styles.promiseCard,
                    index > 0 && { borderTopWidth: 1, borderTopColor: "rgba(188,202,196,0.4)" },
                  ]}
                >
                  <WebTextField
                    compact
                    label="Action Item"
                    value={promise.actionItem}
                    onChangeText={(value) => updatePromise(index, "actionItem", value)}
                    placeholder="e.g. APF Report"
                  />
                  <WebTextField
                    compact
                    label="Owner"
                    value={promise.owner}
                    onChangeText={(value) => updatePromise(index, "owner", value)}
                    placeholder="Owner"
                  />
                  <WebDateField
                    compact
                    label="Deadline"
                    value={promise.deadline}
                    onChange={(value) => updatePromise(index, "deadline", value)}
                  />
                  <WebSelectField
                    compact
                    label="Status"
                    value={promise.status}
                    options={PROMISE_STATUSES.map((status) => ({
                      value: status,
                      label: status,
                    }))}
                    onChange={(value) => updatePromise(index, "status", value)}
                    searchable={false}
                  />
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => removePromise(index)}
                    style={styles.removePromiseButton}
                    accessibilityLabel="Remove action item"
                  >
                    <MaterialIcons name="delete" size={18} color="#ba1a1a" />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() =>
              setPromises((prev) => [
                ...prev,
                { actionItem: "", owner: "", deadline: "", status: "Pending" },
              ])
            }
            style={styles.addPromiseButton}
          >
            <MaterialIcons name="add" size={16} color="#191c1d" />
            <Text style={styles.addPromiseText}>Add Action Item</Text>
          </TouchableOpacity>
        </FormSection>

        {error ? (
          <View style={styles.formErrorBox}>
            <Text style={styles.formErrorText}>{error}</Text>
          </View>
        ) : null}
      </View>
    </WebModal>
  );
}

function TeamCheckInViewModal({
  checkIn,
  memberName,
  memberRole,
  canEdit,
  onClose,
  onEdit,
}: {
  checkIn: any;
  memberName: string;
  memberRole: any;
  canEdit: boolean;
  onClose: () => void;
  onEdit: () => void;
}) {
  const dateLabel = formatDate(toIsoDateOnly(checkIn.date));
  const promises = checkIn.promises || [];
  const lastEditor = checkIn.lastEditedBy?.name;

  return (
    <WebModal
      visible
      title="Team Check-In"
      subtitle={`${memberName || "Team member"}${
        memberRole ? ` · ${formatRoleLabel(memberRole)}` : ""
      } · ${dateLabel}`}
      onClose={onClose}
      maxHeightRatio={0.94}
      footer={
        <View style={{ gap: 8 }}>
          {canEdit ? (
            <TouchableOpacity activeOpacity={0.8} style={styles.primaryButton} onPress={onEdit}>
              <Text style={styles.primaryButtonText}>Edit Check-In</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity activeOpacity={0.75} style={styles.secondaryButton} onPress={onClose}>
            <Text style={styles.secondaryButtonText}>Close</Text>
          </TouchableOpacity>
        </View>
      }
    >
      <View style={{ gap: 16 }}>
        <View style={styles.typePillRow}>
          <View style={styles.typePill}>
            <Text style={styles.typePillText}>{checkInTypeLabel(checkIn.checkInType)}</Text>
          </View>
        </View>

        <ViewSection title="Team Member Details" icon="badge">
          <ViewField label="Name" value={memberName} />
          <ViewField label="Role" value={memberRole ? formatRoleLabel(memberRole) : ""} />
          <ViewField label="Area of Work" value={checkIn.areaOfWork} />
          <ViewField label="Date" value={dateLabel} />
          <ViewField label="Check-In Type" value={checkInTypeLabel(checkIn.checkInType)} />
        </ViewSection>

        <ViewSection title="Update & Agenda" icon="event-note">
          <ViewField label="Top Priorities" value={checkIn.topPriorities} />
          <ViewField label="Key Updates" value={checkIn.keyUpdates} />
          <ViewField label="To Discuss Today" value={checkIn.toDiscussToday} />
        </ViewSection>

        <ViewSection title="Reflections" icon="psychology">
          <ViewField label="Team Member's Reflection" value={checkIn.memberReflection} />
          <ViewField
            label="Director's / Manager's Notes & Feedback"
            value={checkIn.managerNotes}
          />
        </ViewSection>

        <ViewSection title="Support Needed" icon="support-agent">
          <ViewField label="Challenges" value={checkIn.challenges} />
          <ViewField label="Director's Inputs" value={checkIn.directorInputs} />
        </ViewSection>

        <ViewSection title="Promise Tracker" icon="checklist">
          {promises.length === 0 ? (
            <Text style={styles.mutedText}>No action items recorded.</Text>
          ) : (
            <View style={{ gap: 8 }}>
              {promises.map((promise: any, index: number) => {
                const tone = STATUS_STYLES[promise.status] || STATUS_STYLES.Pending;
                return (
                  <View
                    key={promise.id || `${promise.actionItem}-${index}`}
                    style={styles.promiseViewCard}
                  >
                    <Text style={styles.promiseViewTitle}>{promise.actionItem}</Text>
                    <View style={styles.promiseViewMetaRow}>
                      <Text style={styles.promiseViewMeta}>
                        Owner: {promise.owner || "—"}
                      </Text>
                      <Text style={styles.promiseViewMeta}>
                        Deadline:{" "}
                        {promise.deadline ? formatDate(toIsoDateOnly(promise.deadline)) : "—"}
                      </Text>
                    </View>
                    <View style={[styles.promiseStatusPill, { backgroundColor: tone.bg }]}>
                      <Text style={[styles.promiseStatusText, { color: tone.fg }]}>
                        {promise.status || "Pending"}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </ViewSection>

        <View style={styles.submittedRow}>
          <Text style={styles.submittedText}>
            Submitted {formatDateTimeShort(checkIn.submittedAt)}
          </Text>
          {lastEditor ? (
            <Text style={styles.submittedText}>Last updated by {lastEditor}</Text>
          ) : null}
        </View>
      </View>
    </WebModal>
  );
}

/**
 * Team CheckIn section used on staff profile pages, ported from the web app's
 * TeamCheckInSection / TeamCheckInFormModal / TeamCheckInViewModal.
 */
export function TeamCheckInSection({
  userId,
  memberName = "",
  memberRole = null,
  memberManagerId = null,
}: {
  userId: string;
  memberName?: string;
  memberRole?: any;
  memberManagerId?: string | null;
}) {
  const { user: currentUser } = useAuth();
  const [checkIns, setCheckIns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [viewing, setViewing] = useState<any>(null);
  const [editing, setEditing] = useState<any>(null);
  const [creating, setCreating] = useState(false);

  const isOwner = Boolean(currentUser?.id && userId && currentUser.id === userId);
  const isAdmin = String(currentUser?.roleName || "").toUpperCase() === "ADMIN";
  const isManager = Boolean(memberManagerId && currentUser?.id === memberManagerId);
  const canManageFields = isAdmin || isManager;
  const canEditAny = isOwner || canManageFields;
  const roleName = memberRole?.name || memberRole;
  const canCreate = isOwner && canRoleHaveTeamCheckIn(roleName);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError("");
    try {
      const response = await api.get<{ success: boolean; data?: any[] }>(
        `/api/team-check-ins?userId=${encodeURIComponent(userId)}`,
      );
      setCheckIns(response.data || []);
    } catch (err) {
      setError(errorMessage(err, "Could not load Team Check-Ins."));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaved = () => {
    setCreating(false);
    setEditing(null);
    void load();
  };

  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 12 }}>
        <View>
          <Text style={styles.sectionTitle}>Team CheckIn</Text>
          <Text style={styles.sectionSubtitle}>
            {isOwner
              ? "Share your update, reflections, support needs and promises."
              : "Review the update, add your notes and track agreed action items."}
          </Text>
        </View>
        {canCreate ? (
          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.newButton}
            onPress={() => setCreating(true)}
          >
            <MaterialIcons name="add" size={18} color="#ffffff" />
            <Text style={styles.newButtonText}>New Check-In</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {loading ? (
        <LoadingState label="Loading Team Check-Ins..." />
      ) : error ? (
        <View style={styles.errorBox}>
          <MaterialIcons name="error-outline" size={28} color="#ba1a1a" />
          <Text style={styles.errorBoxText}>{error}</Text>
        </View>
      ) : checkIns.length === 0 ? (
        <View style={styles.emptyBox}>
          <MaterialIcons name="fact-check" size={36} color="rgba(61,73,69,0.6)" />
          <Text style={styles.emptyTitle}>No check-ins yet</Text>
          <Text style={styles.emptyText}>
            {isOwner
              ? "Start a new check-in to share your update."
              : "This team member has not submitted a Team Check-In yet."}
          </Text>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          {checkIns.map((checkIn) => {
            const dateLabel = formatDate(toIsoDateOnly(checkIn.date));
            const promiseCount = checkIn.promises?.length || 0;
            return (
              <View key={checkIn.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, flex: 1, minWidth: 0 }}>
                    <View style={styles.cardIcon}>
                      <MaterialIcons name="event-note" size={20} color="#006857" />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.cardDate}>{dateLabel}</Text>
                      <Text style={styles.cardMeta}>
                        {checkInTypeLabel(checkIn.checkInType)}
                        {checkIn.areaOfWork ? ` · ${checkIn.areaOfWork}` : ""}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.submittedPill}>
                    <Text style={styles.submittedPillText}>Submitted</Text>
                  </View>
                </View>

                {checkIn.topPriorities ? (
                  <Text style={styles.prioritiesText} numberOfLines={3}>
                    {checkIn.topPriorities}
                  </Text>
                ) : null}

                <View style={styles.cardFooter}>
                  <Text style={styles.promiseCount}>
                    {promiseCount} action item{promiseCount === 1 ? "" : "s"}
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <TouchableOpacity
                      activeOpacity={0.75}
                      style={styles.viewButton}
                      onPress={() => setViewing(checkIn)}
                    >
                      <Text style={styles.viewButtonText}>View</Text>
                    </TouchableOpacity>
                    {canEditAny ? (
                      <TouchableOpacity
                        activeOpacity={0.75}
                        style={styles.editButton}
                        onPress={() => setEditing(checkIn)}
                      >
                        <MaterialIcons name="edit" size={14} color="#006857" />
                        <Text style={styles.editButtonText}>Edit</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {viewing ? (
        <TeamCheckInViewModal
          checkIn={viewing}
          memberName={memberName}
          memberRole={memberRole}
          canEdit={canEditAny}
          onClose={() => setViewing(null)}
          onEdit={() => {
            setEditing(viewing);
            setViewing(null);
          }}
        />
      ) : null}

      {creating || editing ? (
        <TeamCheckInFormModal
          checkIn={editing}
          memberName={memberName}
          memberRole={memberRole}
          isOwner={isOwner}
          canEditManagerFields={canManageFields}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSaved={handleSaved}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionTitle: { fontSize: 18, lineHeight: 24, fontWeight: "700", color: "#191c1d" },
  sectionSubtitle: { fontSize: 12, lineHeight: 17, color: "#3d4945", marginTop: 2 },
  newButton: {
    height: 40,
    borderRadius: 999,
    backgroundColor: "#006857",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 16,
  },
  newButtonText: { color: "#ffffff", fontSize: 14, fontWeight: "600" },
  errorBox: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(186,26,26,0.3)",
    backgroundColor: "rgba(186,26,26,0.05)",
    paddingHorizontal: 16,
    paddingVertical: 24,
    alignItems: "center",
    gap: 8,
  },
  errorBoxText: { fontSize: 14, fontWeight: "600", color: "#191c1d", textAlign: "center" },
  emptyBox: {
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "#bccac4",
    backgroundColor: "#ffffff",
    paddingHorizontal: 16,
    paddingVertical: 48,
    alignItems: "center",
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#191c1d",
    marginTop: 8,
  },
  emptyText: {
    fontSize: 12,
    lineHeight: 17,
    color: "#3d4945",
    marginTop: 4,
    textAlign: "center",
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.6)",
    backgroundColor: "#ffffff",
    padding: 16,
    gap: 12,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  cardIcon: {
    width: 44,
    height: 44,
    borderRadius: 16,
    backgroundColor: "rgba(0,104,87,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  cardDate: { fontSize: 14, fontWeight: "700", color: "#191c1d" },
  cardMeta: { fontSize: 11, lineHeight: 15, color: "#3d4945", marginTop: 2 },
  submittedPill: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    backgroundColor: "#d1fae5",
  },
  submittedPillText: { fontSize: 10, fontWeight: "700", color: "#065f46" },
  prioritiesText: { fontSize: 12, lineHeight: 17, color: "#3d4945" },
  cardFooter: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 2,
  },
  promiseCount: { fontSize: 11, fontWeight: "500", color: "#3d4945" },
  viewButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#bccac4",
    backgroundColor: "#ffffff",
  },
  viewButtonText: { fontSize: 12, fontWeight: "600", color: "#191c1d" },
  editButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(0,104,87,0.1)",
  },
  editButtonText: { fontSize: 12, fontWeight: "600", color: "#006857" },
  viewSection: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.6)",
    backgroundColor: "#ffffff",
    padding: 16,
  },
  viewSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  viewSectionTitle: { fontSize: 14, fontWeight: "700", color: "#191c1d" },
  viewFieldLabel: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "700",
    letterSpacing: 1,
    color: "#3d4945",
  },
  viewFieldValue: { fontSize: 14, lineHeight: 20, color: "#191c1d", marginTop: 4 },
  viewFieldEmpty: { fontStyle: "italic", color: "rgba(61,73,69,0.7)" },
  viewFieldHint: { fontSize: 11, color: "#3d4945", marginTop: 4 },
  typePillRow: { flexDirection: "row" },
  typePill: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    backgroundColor: "rgba(0,104,87,0.1)",
  },
  typePillText: { fontSize: 10, fontWeight: "700", color: "#006857" },
  formSection: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.6)",
    backgroundColor: "#ffffff",
    padding: 16,
    gap: 12,
  },
  formSectionTitle: { fontSize: 14, fontWeight: "700", color: "#191c1d" },
  formSectionHint: { fontSize: 11, lineHeight: 15, color: "#3d4945", marginTop: 2 },
  formLabel: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 0.5,
    color: "#3d4945",
    marginBottom: 4,
  },
  readOnlyBox: {
    minHeight: 40,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.6)",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "#edeeef",
    justifyContent: "center",
  },
  readOnlyText: { fontSize: 14, fontWeight: "600", color: "#191c1d" },
  mutedText: { fontSize: 12, color: "#3d4945" },
  promisesBox: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.6)",
    overflow: "hidden",
  },
  promiseCard: { padding: 12, gap: 0 },
  removePromiseButton: {
    alignSelf: "flex-end",
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  addPromiseButton: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#bccac4",
    backgroundColor: "#ffffff",
  },
  addPromiseText: { fontSize: 12, fontWeight: "600", color: "#191c1d" },
  formErrorBox: {
    borderRadius: 16,
    backgroundColor: "rgba(186,26,26,0.1)",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  formErrorText: { fontSize: 12, fontWeight: "600", color: "#ba1a1a" },
  promiseViewCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.6)",
    padding: 12,
    gap: 6,
  },
  promiseViewTitle: { fontSize: 14, fontWeight: "600", color: "#191c1d" },
  promiseViewMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 16,
    rowGap: 4,
  },
  promiseViewMeta: { fontSize: 11, color: "#3d4945" },
  promiseStatusPill: {
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  promiseStatusText: { fontSize: 10, fontWeight: "700" },
  submittedRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 16,
    rowGap: 4,
  },
  submittedText: { fontSize: 11, color: "#3d4945" },
  primaryButton: {
    height: 40,
    borderRadius: 999,
    backgroundColor: "#006857",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  primaryButtonText: { color: "#ffffff", fontSize: 14, fontWeight: "600" },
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
  secondaryButtonText: { color: "#191c1d", fontSize: 14, fontWeight: "600" },
});
