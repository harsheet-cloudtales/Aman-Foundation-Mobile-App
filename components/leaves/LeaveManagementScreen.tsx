import { formatStoredDates } from "@/components/leaves/leaveUtils";
import { HolidayManagerModal } from "@/components/leaves/HolidayManagerModal";
import { LeavePolicyModal } from "@/components/leaves/LeavePolicyModal";
import { StaffLeaveBalancesModal } from "@/components/leaves/StaffLeaveBalancesModal";
import { OnLeaveToday } from "@/components/attendance/OnLeaveToday";
import {
  Badge,
  EmptyState,
  ErrorNotice,
  LoadingState,
  PageHeader,
  UI,
  statusTone,
} from "@/components/ui/kit";
import { WebModal } from "@/components/ui/WebModal";
import { WebTextField } from "@/components/ui/FormFields";
import { Pagination } from "@/components/ui/Pagination";
import { useToast } from "@/context/ToastContext";
import { errorMessage } from "@/lib/format";
import {
  canManageHolidays,
  canManageLeavePolicy,
  canReviewLeaves,
  canSelfApplyLeaves,
} from "@/lib/leavePermissions";
import { formatRoleLabel } from "@/lib/roles";
import { leavesApi, type Leave } from "@/lib/services/leaves";
import { useAuth } from "@/lib/useAuth";
import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

const PAGE_SIZE = 10;

type SortKey = "applicant" | "role" | "type" | "dates" | "status" | "created";
type SortDir = "asc" | "desc";

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "created", label: "Newest" },
  { key: "applicant", label: "Applicant" },
  { key: "role", label: "Role" },
  { key: "type", label: "Type" },
  { key: "dates", label: "Dates" },
  { key: "status", label: "Status" },
];

export function LeaveManagementScreen({ onApply }: { onApply: () => void }) {
  const router = useRouter();
  const { user, can } = useAuth();
  const toast = useToast();
  const roleName = user?.roleName;
  const canWrite = can("leaves", "WRITE");
  const canReview = canReviewLeaves(roleName);
  const canManagePolicy = canManageLeavePolicy(roleName);
  const manageHolidays = canManageHolidays(roleName);
  const canApply = canSelfApplyLeaves(roleName, canWrite);

  const [leaves, setLeaves] = useState<Leave[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("created");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [sortOpen, setSortOpen] = useState(false);
  const [page, setPage] = useState(1);

  const [showBalances, setShowBalances] = useState(false);
  const [showHolidays, setShowHolidays] = useState(false);
  const [showPolicy, setShowPolicy] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<Leave | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [submittingRejection, setSubmittingRejection] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const response = await leavesApi.list();
      setLeaves(response.data || []);
    } catch (err) {
      setError(errorMessage(err, "Error fetching leaves"));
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

  const sortedRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = leaves.filter((leave) => {
      if (!query) return true;
      return [
        leave.user?.name,
        formatRoleLabel(leave.user?.role),
        leave.type,
        leave.status,
        leave.reason,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });

    return [...filtered].sort((a, b) => {
      let aValue: string | number;
      let bValue: string | number;
      switch (sortKey) {
        case "applicant":
          aValue = a.user?.name || "";
          bValue = b.user?.name || "";
          break;
        case "role":
          aValue = formatRoleLabel(a.user?.role);
          bValue = formatRoleLabel(b.user?.role);
          break;
        case "type":
          aValue = a.type || "";
          bValue = b.type || "";
          break;
        case "dates":
          aValue = new Date(a.startDate || a.createdAt || 0).getTime();
          bValue = new Date(b.startDate || b.createdAt || 0).getTime();
          break;
        case "status":
          aValue = a.status || "";
          bValue = b.status || "";
          break;
        default:
          aValue = new Date(a.createdAt || 0).getTime();
          bValue = new Date(b.createdAt || 0).getTime();
      }
      const comparison =
        typeof aValue === "number" && typeof bValue === "number"
          ? aValue - bValue
          : String(aValue).localeCompare(String(bValue), undefined, { sensitivity: "base" });
      return sortDir === "asc" ? comparison : -comparison;
    });
  }, [leaves, search, sortKey, sortDir]);

  const pagedRows = useMemo(
    () => sortedRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [sortedRows, page],
  );

  const updateStatus = async (
    leaveId: string,
    status: "APPROVED" | "REJECTED",
    rejectionReason?: string,
  ) => {
    try {
      await leavesApi.review(leaveId, status, rejectionReason);
      toast.success(`Leave ${status.toLowerCase()} successfully`);
      await load(true);
      return true;
    } catch (err) {
      toast.error(errorMessage(err, "Failed to update leave"));
      return false;
    }
  };

  const openReject = (leave: Leave) => {
    setRejectTarget(leave);
    setRejectReason("");
    setRejectError(null);
  };

  const submitRejection = async () => {
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      setRejectError("Rejection reason is required.");
      return;
    }
    setSubmittingRejection(true);
    setRejectError(null);
    const ok = await updateStatus(rejectTarget.id, "REJECTED", rejectReason);
    setSubmittingRejection(false);
    if (ok) {
      setRejectTarget(null);
      setRejectReason("");
    }
  };

  const selectSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir(key === "created" ? "desc" : "asc");
    }
    setPage(1);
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
        <Text style={styles.eyebrow}>Administration Module</Text>
        <PageHeader title="Leave Management" />

        {canReview ? <OnLeaveToday /> : null}

        {error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}

        <View style={styles.panel}>
          <View style={styles.panelHeader}>
            <Text style={styles.panelTitle}>Leave Requests</Text>
            <View style={styles.countPill}>
              <Text style={styles.countPillText}>
                {sortedRows.length} Request{sortedRows.length !== 1 ? "s" : ""}
              </Text>
            </View>
          </View>

          <View style={styles.actionWrap}>
            {canApply ? (
              <ActionChip label="Apply for Leave" icon="add" primary onPress={onApply} />
            ) : null}
            {canReview ? (
              <ActionChip
                label="Staff Leave Balances"
                icon="groups"
                tone="indigo"
                onPress={() => setShowBalances(true)}
              />
            ) : null}
            <ActionChip
              label={manageHolidays ? "Manage Holidays" : "Holiday Calendar"}
              icon="event"
              tone="sky"
              onPress={() => setShowHolidays(true)}
            />
            {canManagePolicy ? (
              <ActionChip
                label="Leave Policy"
                icon="policy"
                onPress={() => setShowPolicy(true)}
              />
            ) : null}
          </View>

          <View style={styles.searchRow}>
            <View style={styles.searchBox}>
              <MaterialIcons name="search" size={17} color={UI.muted} />
              <TextInput
                value={search}
                onChangeText={(value) => {
                  setSearch(value);
                  setPage(1);
                }}
                placeholder="Search by employee, type, status or reason..."
                placeholderTextColor="#94a3b8"
                style={styles.searchInput}
                autoCapitalize="none"
              />
              {search ? (
                <TouchableOpacity onPress={() => setSearch("")} hitSlop={8}>
                  <MaterialIcons name="close" size={17} color={UI.muted} />
                </TouchableOpacity>
              ) : null}
            </View>
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => setSortOpen((prev) => !prev)}
              style={styles.sortButton}
            >
              <MaterialIcons name="sort" size={16} color={UI.primary} />
              <Text style={styles.sortButtonText}>
                {SORT_OPTIONS.find((option) => option.key === sortKey)?.label}{" "}
                {sortDir === "asc" ? "▲" : "▼"}
              </Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.recordCount}>{sortedRows.length} record(s)</Text>

          {sortOpen ? (
            <View style={styles.sortPanel}>
              <Text style={styles.sortPanelLabel}>Sort by (tap again to reverse)</Text>
              <View style={styles.sortOptions}>
                {SORT_OPTIONS.map((option) => {
                  const active = sortKey === option.key;
                  return (
                    <TouchableOpacity
                      key={option.key}
                      onPress={() => selectSort(option.key)}
                      style={[styles.sortChip, active && styles.sortChipActive]}
                    >
                      <Text style={[styles.sortChipText, active && styles.sortChipTextActive]}>
                        {option.label} {active ? (sortDir === "asc" ? "▲" : "▼") : "↕"}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ) : null}

          {loading ? <LoadingState label="Loading leaves..." /> : null}

          {!loading && !error && sortedRows.length === 0 ? (
            <EmptyState
              icon="event-busy"
              title={search ? "No leave requests match this search." : "No leave requests found."}
            />
          ) : null}

          {!loading ? (
            <View style={{ gap: 10 }}>
              {pagedRows.map((leave) => {
                const isOwn = leave.userId === user?.id;
                const showReviewActions = canWrite && leave.status === "PENDING" && !isOwn;
                return (
                  <View key={leave.id} style={styles.leaveCard}>
                    <TouchableOpacity
                      activeOpacity={0.75}
                      onPress={() => router.push(`/leave/${leave.id}` as never)}
                      style={{ gap: 8 }}
                    >
                      <View style={styles.cardTop}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.applicant}>{leave.user?.name || "Unknown"}</Text>
                          <Text style={styles.roleText}>{formatRoleLabel(leave.user?.role)}</Text>
                        </View>
                        <Badge label={leave.status} tone={statusTone(leave.status)} />
                      </View>

                      <View style={styles.typeRow}>
                        <Text style={styles.typeText}>{leave.type}</Text>
                      </View>
                      {leave.compOffWorkedDate || leave.holidayName || leave.medicalCertificateRequired ? (
                        <View style={styles.badgeRow}>
                          {leave.compOffWorkedDate ? (
                            <View style={[styles.metaBadge, { backgroundColor: "#fffbeb", borderColor: "#fde68a" }]}>
                              <Text style={[styles.metaBadgeText, { color: "#b45309" }]}>
                                Worked: {formatStoredDates(leave.compOffWorkedDate)}
                              </Text>
                            </View>
                          ) : null}
                          {leave.holidayName ? (
                            <View style={[styles.metaBadge, { backgroundColor: "#f0f9ff", borderColor: "#bae6fd" }]}>
                              <Text style={[styles.metaBadgeText, { color: "#0369a1" }]}>
                                Holiday: {leave.holidayName}
                              </Text>
                            </View>
                          ) : null}
                          {leave.medicalCertificateRequired ? (
                            <View style={[styles.metaBadge, { backgroundColor: "#fff1f2", borderColor: "#fecdd3" }]}>
                              <Text style={[styles.metaBadgeText, { color: "#be123c" }]}>
                                Medical certificate at office
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      ) : null}

                      <View style={styles.metaLine}>
                        <MaterialIcons name="date-range" size={14} color={UI.muted} />
                        <Text style={styles.dateText}>{formatStoredDates(leave.dates)}</Text>
                      </View>
                      <Text style={styles.reasonText} numberOfLines={3}>
                        {leave.reason || "—"}
                      </Text>

                      {leave.status === "REJECTED" && leave.rejectionReason ? (
                        <View style={styles.rejectBox}>
                          <Text style={styles.rejectText}>
                            <Text style={{ fontWeight: "800" }}>Reason:</Text>{" "}
                            {leave.rejectionReason}
                          </Text>
                        </View>
                      ) : null}
                    </TouchableOpacity>

                    <View style={styles.cardActions}>
                      <TouchableOpacity
                        activeOpacity={0.75}
                        onPress={() => router.push(`/leave/${leave.id}` as never)}
                        style={styles.viewButton}
                      >
                        <MaterialIcons name="visibility" size={15} color="#475569" />
                        <Text style={styles.viewButtonText}>View</Text>
                      </TouchableOpacity>
                      {showReviewActions ? (
                        <>
                          <TouchableOpacity
                            activeOpacity={0.75}
                            onPress={() => void updateStatus(leave.id, "APPROVED")}
                            style={styles.approveButton}
                          >
                            <MaterialIcons name="check" size={15} color="#059669" />
                            <Text style={styles.approveButtonText}>Approve</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            activeOpacity={0.75}
                            onPress={() => openReject(leave)}
                            style={styles.rejectButton}
                          >
                            <MaterialIcons name="close" size={15} color={UI.danger} />
                            <Text style={styles.rejectButtonText}>Reject</Text>
                          </TouchableOpacity>
                        </>
                      ) : null}
                    </View>
                  </View>
                );
              })}
              {sortedRows.length > 0 ? (
                <Pagination
                  currentPage={page}
                  totalItems={sortedRows.length}
                  perPage={PAGE_SIZE}
                  onPageChange={setPage}
                />
              ) : null}
            </View>
          ) : null}
        </View>
      </ScrollView>

      {canReview ? (
        <StaffLeaveBalancesModal visible={showBalances} onClose={() => setShowBalances(false)} />
      ) : null}
      <HolidayManagerModal
        open={showHolidays}
        onClose={() => setShowHolidays(false)}
        canManage={manageHolidays}
      />
      {canManagePolicy ? (
        <LeavePolicyModal visible={showPolicy} onClose={() => setShowPolicy(false)} />
      ) : null}

      <WebModal
        visible={Boolean(rejectTarget)}
        title="Provide Rejection Reason"
        subtitle={rejectTarget ? `${rejectTarget.user?.name || "Employee"} · ${rejectTarget.type}` : undefined}
        icon="close"
        onClose={() => setRejectTarget(null)}
        footer={
          <View style={styles.modalFooter}>
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => setRejectTarget(null)}
              style={styles.cancelRejectButton}
            >
              <Text style={styles.cancelRejectText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.75}
              disabled={submittingRejection}
              onPress={() => void submitRejection()}
              style={[styles.confirmRejectButton, submittingRejection && { opacity: 0.6 }]}
            >
              <Text style={styles.confirmRejectText}>
                {submittingRejection ? "Rejecting..." : "Confirm Rejection"}
              </Text>
            </TouchableOpacity>
          </View>
        }
      >
        {rejectError ? <ErrorNotice message={rejectError} /> : null}
        <WebTextField
          label="Reason"
          value={rejectReason}
          onChangeText={(value) => {
            setRejectReason(value);
            setRejectError(null);
          }}
          placeholder="Why is this leave being rejected?"
          multiline
        />
      </WebModal>
    </View>
  );
}

function ActionChip({
  label,
  icon,
  tone = "primary",
  primary = false,
  onPress,
}: {
  label: string;
  icon: string;
  tone?: "primary" | "indigo" | "sky";
  primary?: boolean;
  onPress: () => void;
}) {
  const palettes = {
    primary: { bg: "rgba(0,104,87,0.1)", border: "rgba(0,104,87,0.2)", fg: UI.primary },
    indigo: { bg: "#eef2ff", border: "#c7d2fe", fg: "#4338ca" },
    sky: { bg: "#f0f9ff", border: "#bae6fd", fg: "#0369a1" },
  };
  const palette = primary
    ? { bg: UI.primary, border: UI.primary, fg: "#fff" }
    : palettes[tone];
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: palette.bg, borderColor: palette.border }]}
    >
      <MaterialIcons name={icon as never} size={14} color={palette.fg} />
      <Text style={[styles.chipText, { color: palette.fg }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background },
  content: { padding: 16, paddingBottom: 36 },
  eyebrow: { fontSize: 11, fontWeight: "800", color: UI.primary, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 2 },
  panel: { backgroundColor: "#fff", borderRadius: 16, borderWidth: 1, borderColor: "rgba(188,202,196,0.15)", padding: 14 },
  panelHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 10 },
  panelTitle: { fontSize: 19, fontWeight: "800", color: UI.text },
  countPill: { backgroundColor: "#f1f5f9", borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  countPillText: { fontSize: 11, fontWeight: "700", color: UI.muted },
  actionWrap: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginBottom: 12 },
  chip: { flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 7 },
  chipText: { fontSize: 11.5, fontWeight: "800" },
  searchRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  searchBox: { flex: 1, minWidth: 190, flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: "rgba(188,202,196,0.6)", borderRadius: 999, paddingHorizontal: 12, height: 38 },
  searchInput: { flex: 1, fontSize: 12.5, color: UI.text, paddingVertical: 0 },
  sortButton: { flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderColor: "rgba(0,104,87,0.25)", backgroundColor: "rgba(0,104,87,0.06)", borderRadius: 999, paddingHorizontal: 10, height: 38 },
  sortButtonText: { fontSize: 11.5, fontWeight: "800", color: UI.primary },
  recordCount: { fontSize: 11.5, color: UI.muted, marginTop: 7, marginBottom: 6 },
  sortPanel: { backgroundColor: "#f8fafc", borderRadius: 12, borderWidth: 1, borderColor: "#e2e8f0", padding: 10, marginBottom: 10 },
  sortPanelLabel: { fontSize: 10.5, fontWeight: "800", color: UI.muted, textTransform: "uppercase", marginBottom: 7 },
  sortOptions: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  sortChip: { borderWidth: 1, borderColor: "#e2e8f0", backgroundColor: "#fff", borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5 },
  sortChipActive: { borderColor: UI.primary, backgroundColor: "rgba(0,104,87,0.08)" },
  sortChipText: { fontSize: 11, fontWeight: "700", color: "#64748b" },
  sortChipTextActive: { color: UI.primary },
  leaveCard: { borderWidth: 1, borderColor: "rgba(188,202,196,0.28)", borderRadius: 14, padding: 12, gap: 10 },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  applicant: { fontSize: 15, fontWeight: "800", color: UI.text },
  roleText: { fontSize: 11.5, fontWeight: "600", color: UI.muted, marginTop: 2 },
  typeRow: { flexDirection: "row", alignItems: "center" },
  typeText: { fontSize: 13, fontWeight: "700", color: "#334155" },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 5 },
  metaBadge: { borderWidth: 1, borderRadius: 5, paddingHorizontal: 5, paddingVertical: 2 },
  metaBadgeText: { fontSize: 9.5, fontWeight: "700" },
  metaLine: { flexDirection: "row", alignItems: "center", gap: 5 },
  dateText: { fontSize: 11.5, color: UI.muted, fontFamily: "monospace" },
  reasonText: { fontSize: 12.5, lineHeight: 18, color: UI.muted },
  rejectBox: { backgroundColor: "#fff1f2", borderWidth: 1, borderColor: "#fecdd3", borderRadius: 9, padding: 8 },
  rejectText: { fontSize: 11.5, color: "#be123c", lineHeight: 16 },
  cardActions: { flexDirection: "row", flexWrap: "wrap", gap: 7, borderTopWidth: 1, borderTopColor: "#f1f5f9", paddingTop: 9 },
  viewButton: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#f1f5f9", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 },
  viewButtonText: { fontSize: 12, fontWeight: "800", color: "#475569" },
  approveButton: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#ecfdf5", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 },
  approveButtonText: { fontSize: 12, fontWeight: "800", color: "#059669" },
  rejectButton: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#fff1f2", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 },
  rejectButtonText: { fontSize: 12, fontWeight: "800", color: UI.danger },
  modalFooter: { flexDirection: "row", gap: 10 },
  cancelRejectButton: { flex: 1, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 999, paddingVertical: 11 },
  cancelRejectText: { fontSize: 13, fontWeight: "700", color: UI.muted },
  confirmRejectButton: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#e11d48", borderRadius: 999, paddingVertical: 11 },
  confirmRejectText: { fontSize: 13, fontWeight: "700", color: "#fff" },
});
