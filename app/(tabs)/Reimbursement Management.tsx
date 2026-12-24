import ReimbursementClaimModal from "@/components/reimbursements/ReimbursementClaimModal";
import ReimbursementReviewSheet from "@/components/reimbursements/ReimbursementReviewSheet";
import ReimbursementStatusBadge from "@/components/reimbursements/ReimbursementStatusBadge";
import {
  Button,
  EmptyState,
  ErrorNotice,
  LoadingState,
  PageHeader,
  SegmentedControl,
  SelectField,
  UI,
} from "@/components/ui/kit";
import { errorMessage, formatCurrency, formatDate } from "@/lib/format";
import {
  canEditClaim,
  canManageRead,
  canOwnRead,
  canSubmitClaim,
  claimPrimaryAction,
  computeReimbursementTotals,
  filterReimbursementClaims,
  isReimbursementAdmin,
  sortReimbursementClaims,
  type ReimbursementAccess,
} from "@/lib/reimbursements/rules";
import { formatRoleLabel } from "@/lib/roles";
import {
  REIMBURSEMENT_STATUSES,
  formatReimbursementStatus,
  reimbursementsApi,
  type Reimbursement,
} from "@/lib/services/reimbursements";
import { useAuth } from "@/lib/useAuth";
import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

type Scope = "mine" | "manage";

const PAGE_SIZE = 10;
const FILTERS = ["ALL", ...REIMBURSEMENT_STATUSES];
const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "amount", label: "Highest amount" },
  { value: "title", label: "Title A–Z" },
];

export default function ReimbursementsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    scope?: string;
    notice?: string;
    new?: string;
    edit?: string;
  }>();
  const { user, isInitializing, can } = useAuth();
  const access: ReimbursementAccess = {
    userId: user?.id,
    roleName: user?.roleName,
    can,
  };

  const admin = isReimbursementAdmin(access);
  const ownRead = canOwnRead(access);
  const manageRead = canManageRead(access);
  const canSubmit = canSubmitClaim(access);

  const allowedScopes = useMemo(() => {
    const next: Scope[] = [];
    if (!admin && ownRead) next.push("mine");
    if (admin || manageRead) next.push("manage");
    return next;
  }, [admin, ownRead, manageRead]);

  const requestedScope =
    typeof params.scope === "string" &&
    (params.scope === "mine" || params.scope === "manage")
      ? params.scope
      : null;

  const defaultScope: Scope | null = admin
    ? "manage"
    : ownRead
      ? "mine"
      : manageRead
        ? "manage"
        : null;

  const [scope, setScope] = useState<Scope | null>(null);
  const [claims, setClaims] = useState<Reimbursement[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState("ALL");
  const [staffFilter, setStaffFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Reimbursement | null>(null);
  const [claimModal, setClaimModal] = useState<
    { mode: "new" } | { mode: "edit"; id: string } | null
  >(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (typeof params.notice === "string" && params.notice) {
      setNotice(params.notice);
      router.setParams({ notice: "" });
    }
  }, [params.notice, router]);

  useEffect(() => {
    const wantsNew = typeof params.new === "string" && Boolean(params.new);
    const editId = typeof params.edit === "string" && params.edit ? params.edit : null;
    if (!wantsNew && !editId) return;

    if (canSubmit) {
      if (wantsNew) setClaimModal({ mode: "new" });
      else if (editId) setClaimModal({ mode: "edit", id: editId });
    }
    router.setParams({ new: "", edit: "" });
  }, [params.new, params.edit, canSubmit, router]);

  useEffect(() => {
    if (isInitializing || !user) return;
    if (allowedScopes.length === 0) {
      const timer = setTimeout(() => router.replace("/" as never), 0);
      return () => clearTimeout(timer);
    }

    const desired: Scope =
      requestedScope && allowedScopes.includes(requestedScope)
        ? requestedScope
        : defaultScope && allowedScopes.includes(defaultScope)
          ? defaultScope
          : allowedScopes[0];

    setScope((previous) => (previous === desired ? previous : desired));
    if (params.scope !== desired) {
      router.setParams({ scope: desired });
    }
  }, [
    isInitializing,
    user,
    allowedScopes,
    requestedScope,
    defaultScope,
    router,
    params.scope,
  ]);

  const previousScopeRef = useRef<Scope | null>(null);
  useEffect(() => {
    if (!scope) return;
    const previous = previousScopeRef.current;
    previousScopeRef.current = scope;
    if (previous === null) return;
    if (previous === scope) return;

    setStatusFilter("ALL");
    setStaffFilter("All");
    setSearch("");
    setSortBy("newest");
    setPage(1);
    setSelected(null);
    setNotice(null);
    setError(null);
    setClaims([]);
  }, [scope]);

  const load = useCallback(
    async (silent = false) => {
      if (!scope) return;
      if (!silent) setLoading(true);
      setError(null);
      try {
        const response = await reimbursementsApi.list(scope);
        setClaims(response.data || []);
      } catch (err) {
        setError(errorMessage(err, "Could not load reimbursement claims."));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [scope],
  );

  useFocusEffect(
    useCallback(() => {
      if (scope) void load();
    }, [scope, load]),
  );

  const switchScope = (next: Scope) => {
    if (!allowedScopes.includes(next) || next === scope) return;
    setScope(next);
    router.setParams({ scope: next });
  };

  const totals = useMemo(() => computeReimbursementTotals(claims), [claims]);

  const staffOptions = useMemo(
    () =>
      Array.from(
        new Set(claims.map((claim) => claim.user?.name).filter(Boolean)),
      )
        .sort()
        .map((name) => ({ label: String(name), value: String(name) })),
    [claims],
  );

  const filteredClaims = useMemo(
    () =>
      filterReimbursementClaims(claims, {
        scope: scope || "mine",
        status: statusFilter,
        staff: staffFilter,
        search,
      }),
    [claims, scope, statusFilter, staffFilter, search],
  );

  const sortedClaims = useMemo(
    () => sortReimbursementClaims(filteredClaims, sortBy),
    [filteredClaims, sortBy],
  );

  const totalPages = Math.max(1, Math.ceil(sortedClaims.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = sortedClaims.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  useEffect(() => {
    setPage(1);
  }, [statusFilter, staffFilter, search, sortBy, scope]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const openClaim = (claim: Reimbursement) => {
    setNotice(null);
    setSelected(claim);
  };

  const handleUpdated = (
    updated: Reimbursement,
    message?: string,
  ) => {
    setClaims((previous) =>
      previous.map((claim) => (claim.id === updated.id ? updated : claim)),
    );
    setSelected(updated);
    if (message) setNotice(message);
  };

  const handleDeleted = (claimId: string) => {
    setClaims((previous) => previous.filter((claim) => claim.id !== claimId));
    setSelected(null);
    setNotice("Reimbursement claim deleted.");
  };

  const isManage = scope === "manage";

  if (isInitializing) {
    return (
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <LoadingState label="Loading reimbursement claims..." />
      </ScrollView>
    );
  }

  if (allowedScopes.length === 0) {
    return (
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <PageHeader title="Reimbursements" />
        <EmptyState
          icon="lock-outline"
          title="Reimbursement access unavailable"
          message="Your account does not have permission to view reimbursement claims."
        />
      </ScrollView>
    );
  }

  if (!scope) {
    return (
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <LoadingState label="Loading reimbursement claims..." />
      </ScrollView>
    );
  }

  const headerTitle = isManage ? "Reimbursement Management" : "Reimbursements";
  const headerSubtitle = isManage
    ? admin
      ? "Approve pending claims directly, track approvals, and record payments."
      : "Verify claims and send them to the Executive Director, track approval, and record payments."
    : "Submit expense claims and track their verification, approval and payment.";

  const workflowNote = isManage
    ? admin
      ? "As the Executive Director you can approve a pending claim directly, or wait for a manager to verify it first. Approved claims are then paid by you or the Accountant."
      : "Claims move from Pending → Verified → Approved → Reimbursed. A manager or accountant verifies the details, the Executive Director approves, and the Executive Director or Accountant records the payment."
    : null;

  return (
    <View style={styles.root}>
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
        <PageHeader
          title={headerTitle}
          subtitle={headerSubtitle}
          right={
            !isManage && canSubmit ? (
              <Button
                title="New Claim"
                icon="add"
                compact
                onPress={() => setClaimModal({ mode: "new" })}
              />
            ) : undefined
          }
        />

        {workflowNote ? (
          <View style={styles.workflowNote}>
            <Text style={styles.workflowNoteText}>{workflowNote}</Text>
          </View>
        ) : null}

        {allowedScopes.length > 1 ? (
          <SegmentedControl
            value={scope}
            onChange={(value) => switchScope(value as Scope)}
            options={[
              { label: "My Claims", value: "mine" },
              { label: "Manage Claims", value: "manage" },
            ]}
          />
        ) : null}

        {notice ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>{notice}</Text>
            <TouchableOpacity
              onPress={() => setNotice(null)}
              hitSlop={8}
              accessibilityLabel="Dismiss message"
            >
              <MaterialIcons name="close" size={17} color="#047857" />
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={styles.statsGrid}>
          <StatCard
            label={isManage ? "Pending Review" : "Pending Claims"}
            amount={formatCurrency(totals.pending)}
            sub={
              isManage
                ? `${totals.pendingCount} claim${totals.pendingCount === 1 ? "" : "s"} awaiting verification`
                : `${totals.pendingCount} awaiting verification`
            }
            tone="amber"
          />
          <StatCard
            label={
              isManage ? "Verified · Awaiting ED" : "Verified"
            }
            amount={formatCurrency(totals.verified)}
            sub={
              isManage
                ? `${totals.verifiedCount} claim${totals.verifiedCount === 1 ? "" : "s"} with Executive Director`
                : `${totals.verifiedCount} awaiting Executive Director approval`
            }
            tone="violet"
          />
          <StatCard
            label={isManage ? "Approved · Awaiting Payment" : "Approved"}
            amount={formatCurrency(totals.approved)}
            sub={
              isManage
                ? `${totals.approvedCount} claim${totals.approvedCount === 1 ? "" : "s"}`
                : `${totals.approvedCount} awaiting payment`
            }
            tone="emerald"
          />
          <StatCard
            label="Reimbursed"
            amount={formatCurrency(totals.reimbursed)}
            sub={isManage ? "Total paid out" : "Total paid out to you"}
            tone="blue"
          />
        </View>

        <View style={styles.listPanel}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {FILTERS.map((status) => {
              const count =
                status === "ALL"
                  ? claims.length
                  : claims.filter((claim) => claim.status === status).length;
              const active = statusFilter === status;
              return (
                <TouchableOpacity
                  key={status}
                  onPress={() => setStatusFilter(status)}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      active && { color: "#fff" },
                    ]}
                  >
                    {status === "ALL"
                      ? "All"
                      : formatReimbursementStatus(status).toLowerCase()}{" "}
                    ({count})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.searchRow}>
            <MaterialIcons name="search" size={20} color="#94a3b8" />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search claims..."
              placeholderTextColor="#94a3b8"
              style={styles.searchInput}
              accessibilityLabel="Search reimbursement claims"
            />
          </View>

          <View style={styles.selectRow}>
            {isManage ? (
              <View style={{ flex: 1 }}>
                <SelectField
                  value={staffFilter}
                  options={[
                    { label: "All staff", value: "All" },
                    ...staffOptions,
                  ]}
                  onChange={setStaffFilter}
                  placeholder="All staff"
                  searchable
                />
              </View>
            ) : null}
            <View style={{ flex: 1 }}>
              <SelectField
                value={sortBy}
                options={SORT_OPTIONS}
                onChange={setSortBy}
                placeholder="Newest first"
              />
            </View>
          </View>

          {loading ? (
            <LoadingState label="Loading claims..." />
          ) : error ? (
            <View style={{ padding: 12 }}>
              <ErrorNotice message={error} onRetry={() => void load()} />
            </View>
          ) : pageItems.length === 0 ? (
            <View style={styles.emptyWrap}>
              <EmptyState
                icon={isManage ? "approval" : "receipt-long"}
                title={
                  claims.length === 0
                    ? isManage
                      ? "No reimbursement claims to review."
                      : "No reimbursement claims yet."
                    : "No claims match this filter."
                }
                action={
                  claims.length === 0 && !isManage && canSubmit ? (
                    <Button
                      title="Submit your first claim"
                      compact
                      variant="secondary"
                      onPress={() => setClaimModal({ mode: "new" })}
                    />
                  ) : undefined
                }
              />
            </View>
          ) : (
            pageItems.map((claim) => (
              <ClaimRow
                key={claim.id}
                claim={claim}
                isManage={isManage}
                access={access}
                onOpen={() => openClaim(claim)}
                onEdit={() => {
                  setSelected(null);
                  setClaimModal({ mode: "edit", id: claim.id });
                }}
              />
            ))
          )}

          {sortedClaims.length > 0 ? (
            <View style={styles.pagination}>
              <TouchableOpacity
                disabled={currentPage <= 1}
                onPress={() => setPage((value) => Math.max(1, value - 1))}
                style={[
                  styles.pageButton,
                  currentPage <= 1 && { opacity: 0.4 },
                ]}
              >
                <Text style={styles.pageButtonText}>Previous</Text>
              </TouchableOpacity>
              <Text style={styles.pageInfo}>
                Page {currentPage} of {totalPages}
              </Text>
              <TouchableOpacity
                disabled={currentPage >= totalPages}
                onPress={() =>
                  setPage((value) => Math.min(totalPages, value + 1))
                }
                style={[
                  styles.pageButton,
                  currentPage >= totalPages && { opacity: 0.4 },
                ]}
              >
                <Text style={styles.pageButtonText}>Next</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <ReimbursementReviewSheet
        visible={Boolean(selected)}
        claim={selected}
        access={access}
        mode={isManage ? "manage" : "self"}
        onClose={() => setSelected(null)}
        onClaimUpdated={handleUpdated}
        onDeleted={handleDeleted}
        onEdit={(claim) => {
          setSelected(null);
          setClaimModal({ mode: "edit", id: claim.id });
        }}
      />

      {claimModal ? (
        <ReimbursementClaimModal
          editId={claimModal.mode === "edit" ? claimModal.id : null}
          access={access}
          onClose={() => setClaimModal(null)}
          onSaved={(message) => {
            setClaimModal(null);
            setNotice(message);
            void load(true);
          }}
        />
      ) : null}
    </View>
  );
}

function StatCard({
  label,
  amount,
  sub,
  tone,
}: {
  label: string;
  amount: string;
  sub: string;
  tone: "amber" | "violet" | "emerald" | "blue";
}) {
  const palette = {
    amber: { bg: "#fffbeb", border: "#fde68a", label: "#b45309", value: "#78350f" },
    violet: { bg: "#f5f3ff", border: "#ddd6fe", label: "#6d28d9", value: "#4c1d95" },
    emerald: { bg: "#ecfdf5", border: "#a7f3d0", label: "#047857", value: "#064e3b" },
    blue: { bg: "#eff6ff", border: "#bfdbfe", label: "#1d4ed8", value: "#1e3a8a" },
  }[tone];

  return (
    <View
      style={[
        styles.statCard,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      <Text style={[styles.statLabel, { color: palette.label }]}>{label}</Text>
      <Text style={[styles.statValue, { color: palette.value }]}>{amount}</Text>
      <Text style={[styles.statSub, { color: palette.label }]}>{sub}</Text>
    </View>
  );
}

function ClaimRow({
  claim,
  isManage,
  access,
  onOpen,
  onEdit,
}: {
  claim: Reimbursement;
  isManage: boolean;
  access: ReimbursementAccess;
  onOpen: () => void;
  onEdit: () => void;
}) {
  const action = isManage
    ? claimPrimaryAction(access, claim)
    : { label: "View Details", icon: "visibility" };
  const canEdit = !isManage && canEditClaim(access, claim);
  const itemCount = claim.items?.length || 0;

  return (
    <View style={styles.claimRow}>
      <View style={styles.claimTop}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.claimTitleRow}>
            <Text style={styles.claimTitle}>{claim.title}</Text>
            <ReimbursementStatusBadge status={claim.status} />
          </View>

          {isManage ? (
            <Text style={styles.claimMeta}>
              {claim.user?.name || "Staff member"}
              {claim.user?.department ? ` · ${claim.user.department}` : ""}
              {claim.user?.role?.name
                ? ` · ${formatRoleLabel(claim.user.role)}`
                : ""}
            </Text>
          ) : claim.purpose ? (
            <Text style={styles.claimPurpose} numberOfLines={2}>
              {claim.purpose}
            </Text>
          ) : null}

          <Text style={styles.claimSubmitted}>
            Submitted {formatDate(claim.createdAt)} · {itemCount} expense line
            {itemCount === 1 ? "" : "s"}
          </Text>
        </View>

        <View style={styles.claimAmounts}>
          <Text style={styles.claimAmountLabel}>Claimed</Text>
          <Text style={styles.claimAmountValue}>
            {formatCurrency(claim.totalClaimed)}
          </Text>
          {isManage && claim.status === "VERIFIED" ? (
            <Text style={[styles.claimSubAmount, { color: "#6d28d9" }]}>
              {formatCurrency(claim.totalApproved)} verified
            </Text>
          ) : null}
          {isManage && claim.status === "APPROVED" ? (
            <Text style={[styles.claimSubAmount, { color: "#047857" }]}>
              {formatCurrency(claim.totalApproved)} approved
            </Text>
          ) : null}
          {claim.status === "REIMBURSED" ? (
            <Text
              style={[
                styles.claimSubAmount,
                { color: isManage ? "#1d4ed8" : "#047857" },
              ]}
            >
              {formatCurrency(
                isManage
                  ? claim.totalReimbursed
                  : (claim.totalReimbursed ?? claim.totalApproved),
              )}{" "}
              reimbursed
            </Text>
          ) : null}
        </View>
      </View>

      <View style={styles.claimActions}>
        {canEdit ? (
          <TouchableOpacity onPress={onEdit} style={styles.editButton}>
            <MaterialIcons name="edit" size={15} color={UI.text} />
            <Text style={styles.editButtonText}>Edit</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity onPress={onOpen} style={styles.openButton}>
          <MaterialIcons
            name={action.icon as never}
            size={15}
            color="#fff"
          />
          <Text style={styles.openButtonText}>{action.label}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: UI.background },
  screen: { flex: 1, backgroundColor: UI.background },
  content: { padding: 16, paddingBottom: 32 },
  workflowNote: {
    borderWidth: 1,
    borderColor: "#e2e8f0",
    backgroundColor: "#f8fafc",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  workflowNoteText: { fontSize: 12, color: UI.muted, lineHeight: 18 },
  successBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#ecfdf5",
    borderWidth: 1,
    borderColor: "#a7f3d0",
    borderRadius: 10,
    padding: 11,
    marginBottom: 12,
  },
  successText: { flex: 1, color: "#047857", fontSize: 13, fontWeight: "700" },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 10,
    marginBottom: 14,
  },
  statCard: {
    width: "48.5%",
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    minHeight: 112,
  },
  statLabel: {
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.7,
    textTransform: "uppercase",
    lineHeight: 14,
  },
  statValue: { fontSize: 18, fontWeight: "800", marginTop: 7 },
  statSub: { fontSize: 10.5, marginTop: 5, lineHeight: 14 },
  listPanel: {
    borderWidth: 1,
    borderColor: "#e8edf2",
    backgroundColor: "#fff",
    borderRadius: 14,
    overflow: "hidden",
  },
  filterRow: {
    gap: 7,
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 4,
  },
  filterChip: {
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 7,
    backgroundColor: "#f1f5f9",
  },
  filterChipActive: { backgroundColor: UI.primary },
  filterChipText: {
    fontSize: 10.5,
    fontWeight: "800",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: "#475569",
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 12,
    marginTop: 8,
    borderWidth: 1,
    borderColor: "#dbe3ea",
    borderRadius: 999,
    paddingHorizontal: 12,
    height: 42,
  },
  searchInput: { flex: 1, fontSize: 14, color: UI.text, height: 42 },
  selectRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 12,
  },
  emptyWrap: { paddingVertical: 8 },
  claimRow: {
    borderTopWidth: 1,
    borderTopColor: "#eef2f6",
    padding: 14,
  },
  claimTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  claimTitleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 7,
  },
  claimTitle: {
    fontSize: 15.5,
    fontWeight: "800",
    color: UI.text,
    flexShrink: 1,
  },
  claimPurpose: {
    fontSize: 12.5,
    color: UI.muted,
    lineHeight: 18,
    marginTop: 5,
  },
  claimMeta: {
    fontSize: 12.5,
    color: UI.muted,
    lineHeight: 18,
    marginTop: 5,
  },
  claimSubmitted: { fontSize: 11.5, color: UI.muted, marginTop: 6 },
  claimAmounts: { alignItems: "flex-end", maxWidth: 112 },
  claimAmountLabel: {
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: "#94a3b8",
  },
  claimAmountValue: { fontSize: 16, fontWeight: "800", color: UI.text, marginTop: 2 },
  claimSubAmount: { fontSize: 10.5, fontWeight: "700", marginTop: 3, textAlign: "right" },
  claimActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: "#f1f5f9",
  },
  openButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: UI.primary,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  openButtonText: { color: "#fff", fontSize: 11.5, fontWeight: "700" },
  editButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#fff",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  editButtonText: { color: UI.text, fontSize: 11.5, fontWeight: "700" },
  pagination: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: "#eef2f6",
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  pageButton: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  pageButtonText: { fontSize: 11.5, fontWeight: "700", color: UI.text },
  pageInfo: { fontSize: 11.5, color: UI.muted, fontWeight: "600" },
});
