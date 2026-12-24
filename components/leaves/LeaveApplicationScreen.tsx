import LeaveForm from "@/components/leaves/LeaveForm";
import { formatStoredDates } from "@/components/leaves/leaveUtils";
import { HolidayManagerModal } from "@/components/leaves/HolidayManagerModal";
import { LeaveBalanceOverview } from "@/components/leaves/LeaveBalanceOverview";
import { LeaveDetailsPanel } from "@/components/leaves/LeaveDetailsPanel";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorNotice,
  LoadingState,
  PageHeader,
  UI,
  statusTone,
} from "@/components/ui/kit";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { WebModal } from "@/components/ui/WebModal";
import { Pagination } from "@/components/ui/Pagination";
import { useToast } from "@/context/ToastContext";
import { errorMessage } from "@/lib/format";
import { getCalendarYearStart } from "@/lib/leavePolicy";
import { canManageHolidays, canSelfApplyLeaves } from "@/lib/leavePermissions";
import { holidaysApi, type Holiday } from "@/lib/services/holidays";
import {
  leavesApi,
  type Leave,
  type LeavePayload,
  type LeaveSummary,
  type LeaveTypeConfig,
} from "@/lib/services/leaves";
import { useAuth } from "@/lib/useAuth";
import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

const PAGE_SIZE = 10;

export function LeaveApplicationScreen({
  autoApply = false,
  onAutoApplied,
}: {
  autoApply?: boolean;
  onAutoApplied?: () => void;
}) {
  const { user, can } = useAuth();
  const toast = useToast();
  const canWrite = can("leaves", "WRITE");
  const canApply = canSelfApplyLeaves(user?.roleName, canWrite);
  const manageHolidays = canManageHolidays(user?.roleName);

  const [leaves, setLeaves] = useState<Leave[]>([]);
  const [configs, setConfigs] = useState<LeaveTypeConfig[]>([]);
  const [summary, setSummary] = useState<LeaveSummary | null>(null);
  const [holidayKeys, setHolidayKeys] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const [applyOpen, setApplyOpen] = useState(false);
  const [editing, setEditing] = useState<Leave | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Leave | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [viewing, setViewing] = useState<Leave | null>(null);
  const [showHolidays, setShowHolidays] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const holidayYear = getCalendarYearStart();
        const [leaveResponse, configResponse, summaryResponse, holidayResponse, prevHolidayResponse] =
          await Promise.all([
            leavesApi.list(),
            leavesApi.configs(),
            leavesApi.summary().catch(() => null),
            holidaysApi.list(holidayYear).catch(() => null),
            holidaysApi.list(holidayYear - 1).catch(() => null),
          ]);

        const mine = (leaveResponse.data || []).filter((leave) => leave.userId === user?.id);
        setLeaves(mine);
        setConfigs((configResponse.data || []).filter((config) => config.active));
        setSummary(summaryResponse?.data || null);

        const holidays = [
          ...(holidayResponse?.data || []),
          ...(prevHolidayResponse?.data || []),
        ] as Holiday[];
        setHolidayKeys([
          ...new Set(
            holidays
              .filter((holiday) => holiday.type === "PUBLIC")
              .map((holiday) => holiday.dateKey)
              .filter(Boolean),
          ),
        ]);
      } catch (err) {
        setError(errorMessage(err, "Error fetching leaves"));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user?.id],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const pagedLeaves = useMemo(
    () => leaves.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [leaves, page],
  );

  const openApply = () => {
    setEditing(null);
    setFormError(null);
    setApplyOpen(true);
  };

  useEffect(() => {
    if (autoApply && !loading && canApply) {
      openApply();
      onAutoApplied?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoApply, loading, canApply]);

  const openEdit = (leave: Leave) => {
    setEditing(leave);
    setFormError(null);
    setApplyOpen(true);
  };

  const closeForm = () => {
    setApplyOpen(false);
    setEditing(null);
    setFormError(null);
  };

  const submit = async (payload: LeavePayload) => {
    setSubmitting(true);
    setFormError(null);
    try {
      if (editing) {
        await leavesApi.update(editing.id, payload);
        toast.success("Leave request updated successfully!");
      } else {
        const response = await leavesApi.create(payload);
        toast.success(
          response.data?.medicalCertificateRequired
            ? "Leave request submitted. Remember to submit the medical certificate at the office."
            : "Leave request submitted successfully!",
        );
      }
      closeForm();
      await load(true);
    } catch (err) {
      setFormError(
        errorMessage(err, editing ? "Failed to update leave" : "Failed to submit leave"),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (leave: Leave) => {
    setDeleting(true);
    try {
      await leavesApi.remove(leave.id);
      toast.success("Leave request deleted successfully.");
      if (editing?.id === leave.id) closeForm();
      await load(true);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to delete leave request"));
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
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
        <Text style={styles.eyebrow}>Self Service</Text>
        <PageHeader
          title="Leave Application"
          right={
            canApply ? (
              <Button
                title="Apply for Leave"
                icon="add"
                compact
                disabled={loading}
                onPress={openApply}
              />
            ) : undefined
          }
        />

        <View style={styles.toolbarRow}>
          <Button
            title={manageHolidays ? "Manage Holidays" : "Holiday Calendar"}
            icon="event"
            variant="secondary"
            compact
            onPress={() => setShowHolidays(true)}
          />
        </View>

        {error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}
        {loading ? <LoadingState label="Loading leave balances..." /> : null}

        {!loading ? <LeaveBalanceOverview summary={summary} /> : null}

        {!loading && !error ? (
          <Card style={{ marginTop: 8 }}>
            <Text style={styles.sectionTitle}>My Leave History</Text>
            {leaves.length === 0 ? (
              <EmptyState
                icon="event-available"
                title="No leave requests found."
                message={canApply ? "Apply for leave to see your requests here." : undefined}
              />
            ) : (
              <View style={{ gap: 10 }}>
                {pagedLeaves.map((leave) => (
                  <View key={leave.id} style={styles.leaveCard}>
                    <View style={styles.leaveTop}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.leaveType}>{leave.type}</Text>
                        {leave.holidayName ? (
                          <Text style={styles.holidayText}>Holiday: {leave.holidayName}</Text>
                        ) : null}
                        {leave.medicalCertificateRequired ? (
                          <Text style={styles.medicalText}>
                            Medical certificate required at office
                          </Text>
                        ) : null}
                      </View>
                      <Badge label={leave.status} tone={statusTone(leave.status)} />
                    </View>

                    <View style={styles.metaRow}>
                      <MaterialIcons name="date-range" size={14} color={UI.muted} />
                      <Text style={styles.dateText}>{formatStoredDates(leave.dates)}</Text>
                    </View>

                    <Text style={styles.reasonText}>{leave.reason || "—"}</Text>

                    {leave.status === "REJECTED" && leave.rejectionReason ? (
                      <View style={styles.rejectBox}>
                        <Text style={styles.rejectText}>
                          <Text style={{ fontWeight: "800" }}>Reason:</Text>{" "}
                          {leave.rejectionReason}
                        </Text>
                      </View>
                    ) : null}

                    <View style={styles.cardActions}>
                      <TouchableOpacity
                        activeOpacity={0.75}
                        onPress={() => setViewing(leave)}
                        style={styles.secondaryAction}
                      >
                        <MaterialIcons name="visibility" size={14} color="#475569" />
                        <Text style={styles.secondaryActionText}>View</Text>
                      </TouchableOpacity>
                      {leave.status === "PENDING" && leave.userId === user?.id ? (
                        <>
                          <TouchableOpacity
                            activeOpacity={0.75}
                            onPress={() => openEdit(leave)}
                            style={styles.secondaryAction}
                          >
                            <MaterialIcons name="edit" size={14} color="#475569" />
                            <Text style={styles.secondaryActionText}>Edit</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            activeOpacity={0.75}
                            onPress={() => setDeleteTarget(leave)}
                            style={styles.dangerAction}
                          >
                            <MaterialIcons name="delete-outline" size={14} color={UI.danger} />
                            <Text style={styles.dangerActionText}>Delete</Text>
                          </TouchableOpacity>
                        </>
                      ) : null}
                    </View>
                  </View>
                ))}
                <Pagination
                  currentPage={page}
                  totalItems={leaves.length}
                  perPage={PAGE_SIZE}
                  onPageChange={setPage}
                />
              </View>
            )}
          </Card>
        ) : null}
      </ScrollView>

      <WebModal
        visible={applyOpen}
        title={editing ? "Edit Leave Request" : "Apply for Leave"}
        subtitle={editing ? "Update your pending request" : "Submit a new leave request"}
        icon="event-available"
        onClose={closeForm}
      >
        {applyOpen ? (
          <LeaveForm
            key={editing?.id || "new"}
            configs={configs}
            initial={editing}
            summary={summary}
            holidayDateKeys={holidayKeys}
            submitting={submitting}
            error={formError}
            onSubmit={(payload) => void submit(payload)}
            onCancel={closeForm}
            submitLabel={editing ? "Save Changes" : "Submit Request"}
          />
        ) : null}
      </WebModal>

      <WebModal
        visible={Boolean(viewing)}
        title="Leave Details"
        subtitle={viewing?.user?.name || user?.name || "Unknown applicant"}
        icon="event-note"
        onClose={() => setViewing(null)}
        footer={
          <Button title="Close" compact onPress={() => setViewing(null)} />
        }
      >
        {viewing ? <LeaveDetailsPanel leave={viewing} /> : null}
      </WebModal>

      <HolidayManagerModal
        open={showHolidays}
        onClose={() => setShowHolidays(false)}
        canManage={manageHolidays}
      />

      <ConfirmDialog
        visible={Boolean(deleteTarget)}
        title="Delete Leave Request"
        message={
          deleteTarget
            ? `Delete your ${deleteTarget.type || "leave"} request for ${formatStoredDates(deleteTarget.dates)}? This cannot be undone.`
            : "Delete this leave request? This cannot be undone."
        }
        confirmText={deleting ? "Deleting..." : "Delete"}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void handleDelete(deleteTarget);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background },
  content: { padding: 16, paddingBottom: 36 },
  eyebrow: { fontSize: 11, fontWeight: "800", color: UI.primary, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 2 },
  toolbarRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  sectionTitle: { fontSize: 19, fontWeight: "800", color: UI.text, marginBottom: 14 },
  leaveCard: { borderWidth: 1, borderColor: "rgba(188,202,196,0.25)", borderRadius: 14, padding: 12, gap: 8 },
  leaveTop: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  leaveType: { fontSize: 15, fontWeight: "800", color: UI.text },
  holidayText: { fontSize: 11.5, fontWeight: "700", color: "#0369a1", marginTop: 3 },
  medicalText: { fontSize: 11.5, fontWeight: "700", color: "#b45309", marginTop: 3 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  dateText: { fontSize: 11.5, color: UI.muted, fontFamily: "monospace" },
  reasonText: { fontSize: 12.5, lineHeight: 18, color: UI.muted },
  rejectBox: { backgroundColor: "#fff1f2", borderWidth: 1, borderColor: "#fecdd3", borderRadius: 9, padding: 8 },
  rejectText: { fontSize: 11.5, color: "#be123c", lineHeight: 16 },
  cardActions: { flexDirection: "row", gap: 8, marginTop: 2 },
  secondaryAction: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#f1f5f9", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 },
  secondaryActionText: { fontSize: 12, fontWeight: "800", color: "#475569" },
  dangerAction: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#fff1f2", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 },
  dangerActionText: { fontSize: 12, fontWeight: "800", color: UI.danger },
});
