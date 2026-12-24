import { RejectTravelRequestModal, SendBackTravelRequestModal } from "@/components/travel/TravelReviewModals";
import { TravelActionButton } from "@/components/travel/TravelActionButton";
import { TravelRequestRow } from "@/components/travel/TravelRequestRow";
import { CompactSelect } from "@/components/ui/CompactSelect";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { WebSelectField } from "@/components/ui/FormFields";
import {
  EmptyState,
  ErrorNotice,
  LoadingState,
  PageHeader,
  UI,
} from "@/components/ui/kit";
import { Pagination } from "@/components/ui/Pagination";
import { useToast } from "@/context/ToastContext";
import { errorMessage } from "@/lib/format";
import { isAdminRole } from "@/lib/roles";
import {
  TRAVEL_SORT_OPTIONS,
  travelApi,
  type TravelRequest,
} from "@/lib/services/travel";
import { usePagination } from "@/lib/usePagination";
import { useAuth } from "@/lib/useAuth";
import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

type BusyAction = "APPROVED" | "COMPLETED" | "DELETE";

/**
 * Travel Management page, mirroring aman_foundation/src/app/travel/manage.
 * ADMIN sees the whole organisation; everyone else sees their reporting team.
 */
export default function TravelManagementScreen() {
  const router = useRouter();
  const toast = useToast();
  const { user, can, isInitializing } = useAuth();
  const isAdmin = isAdminRole(user?.roleName);
  const canRead = isAdmin || can("travel-management", "READ");
  const canReview = can("travel-management", "WRITE");
  const canDelete = isAdmin;

  const [requests, setRequests] = useState<TravelRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [staffFilter, setStaffFilter] = useState("All");
  const [sortBy, setSortBy] = useState("newest");

  const [inlineBusy, setInlineBusy] = useState<{
    id: string;
    action: BusyAction;
  } | null>(null);
  const [rejectTarget, setRejectTarget] = useState<TravelRequest | null>(null);
  const [revertTarget, setRevertTarget] = useState<TravelRequest | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TravelRequest | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const response = await travelApi.list("manage");
      setRequests(response.data || []);
    } catch (err) {
      setError(errorMessage(err, "Could not load travel requests."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (isInitializing || !user) return;
    if (!canRead) {
      router.replace("/" as never);
    }
  }, [canRead, isInitializing, router, user]);

  useFocusEffect(
    useCallback(() => {
      if (!canRead) return;
      void load();
    }, [canRead, load]),
  );

  const staffOptions = useMemo(
    () =>
      Array.from(
        new Set(requests.map((request) => request.user?.name).filter(Boolean)),
      ).sort() as string[],
    [requests],
  );

  const staffSelectOptions = useMemo(
    () => [
      { value: "All", label: "All staff" },
      ...staffOptions.map((name) => ({ value: name, label: name })),
    ],
    [staffOptions],
  );

  const filteredRequests = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = requests.filter((request) => {
      const matchesSearch =
        !query ||
        (request.destination || "").toLowerCase().includes(query) ||
        (request.purpose || "").toLowerCase().includes(query) ||
        (request.user?.name || "").toLowerCase().includes(query);
      const matchesStaff =
        staffFilter === "All" || request.user?.name === staffFilter;
      return matchesSearch && matchesStaff;
    });

    switch (sortBy) {
      case "oldest":
        return [...filtered].sort(
          (a, b) =>
            new Date(a.createdAt || 0).getTime() -
            new Date(b.createdAt || 0).getTime(),
        );
      case "travelDate":
        return [...filtered].sort(
          (a, b) =>
            new Date(a.startDate || 0).getTime() -
            new Date(b.startDate || 0).getTime(),
        );
      case "destination":
        return [...filtered].sort((a, b) =>
          (a.destination || "").localeCompare(b.destination || ""),
        );
      default:
        return [...filtered].sort(
          (a, b) =>
            new Date(b.createdAt || 0).getTime() -
            new Date(a.createdAt || 0).getTime(),
        );
    }
  }, [requests, searchQuery, staffFilter, sortBy]);

  const pager = usePagination(filteredRequests, 10);
  const pendingCount = requests.filter(
    (request) => request.status === "PENDING",
  ).length;

  const updateRequest = (updated: TravelRequest) => {
    setRequests((current) =>
      current.map((request) =>
        request.id === updated.id ? updated : request,
      ),
    );
  };

  const runDirectReview = async (
    request: TravelRequest,
    status: "APPROVED" | "COMPLETED",
  ) => {
    if (inlineBusy) return;
    setInlineBusy({ id: request.id, action: status });
    try {
      const response = await travelApi.review(request.id, { status });
      updateRequest(response.data);
      toast.success(
        status === "APPROVED" ? "Request approved!" : "Marked as completed",
      );
    } catch (err) {
      toast.error(
        errorMessage(err, status === "APPROVED" ? "Failed to approve" : "Failed"),
      );
    } finally {
      setInlineBusy(null);
    }
  };

  const deleteRequest = async (request: TravelRequest) => {
    if (inlineBusy) return;
    setInlineBusy({ id: request.id, action: "DELETE" });
    try {
      await travelApi.remove(request.id);
      setRequests((current) =>
        current.filter((item) => item.id !== request.id),
      );
      toast.success("Travel request deleted");
    } catch (err) {
      toast.error(errorMessage(err, "Failed to delete request"));
    } finally {
      setInlineBusy(null);
    }
  };

  if (isInitializing || !canRead) {
    return (
      <View style={styles.redirecting}>
        <LoadingState label={isInitializing ? "Loading..." : "Redirecting..."} />
      </View>
    );
  }

  return (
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
      <PageHeader
        title="Travel Management"
        subtitle={
          isAdmin
            ? "Review and approve travel requests across the organisation."
            : "Review travel requests from your reporting team."
        }
      />

      {pendingCount > 0 ? (
        <View style={styles.pendingBadge}>
          <Text style={styles.pendingBadgeText}>{pendingCount} Pending</Text>
        </View>
      ) : null}

      <View style={styles.toolbarPanel}>
        <View style={styles.searchRow}>
          <MaterialIcons name="search" size={19} color="#3d4945" />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search by destination, purpose or staff..."
            placeholderTextColor="rgba(61,73,69,0.7)"
            accessibilityLabel="Search travel requests"
            style={styles.searchInput}
          />
        </View>

        <WebSelectField
          compact
          value={staffFilter}
          options={staffSelectOptions}
          onChange={setStaffFilter}
          placeholder="All staff"
          searchPlaceholder="Search staff..."
          searchable
          presentation="sheet"
          containerStyle={styles.staffField}
        />

        <View style={styles.filterActionsRow}>
          <View style={styles.sortGroup}>
            <Text style={styles.sortLabel}>Sort</Text>
            <View style={styles.sortSelect}>
              <CompactSelect
                value={sortBy}
                options={TRAVEL_SORT_OPTIONS}
                onChange={setSortBy}
                style={styles.sortSelectTrigger}
              />
            </View>
          </View>
          {searchQuery || staffFilter !== "All" ? (
            <TravelActionButton
              title="Clear"
              variant="outline"
              onPress={() => {
                setSearchQuery("");
                setStaffFilter("All");
              }}
              style={styles.clearButton}
            />
          ) : null}
        </View>
      </View>

      {error ? (
        <View style={styles.statePanel}>
          <ErrorNotice message={error} onRetry={() => void load()} />
        </View>
      ) : null}
      {loading && !error ? (
        <View style={styles.statePanel}>
          <LoadingState label="Loading travel requests..." />
        </View>
      ) : null}

      {!loading && !error && filteredRequests.length === 0 ? (
        <View style={styles.statePanel}>
          <EmptyState
            icon="flight"
            title={
              isAdmin
                ? "No travel requests found."
                : "No travel requests from your team yet."
            }
          />
        </View>
      ) : null}

      {!loading && !error && filteredRequests.length > 0 ? (
        <>
          {pager.pageItems.map((request) => (
            <TravelRequestRow
              key={request.id}
              request={request}
              variant="manage"
              canReview={canReview}
              canDelete={canDelete}
              busyAction={
                inlineBusy?.id === request.id ? inlineBusy.action : null
              }
              onApprove={() => void runDirectReview(request, "APPROVED")}
              onComplete={() => void runDirectReview(request, "COMPLETED")}
              onReject={() => setRejectTarget(request)}
              onRevert={() => setRevertTarget(request)}
              onDelete={() => setDeleteTarget(request)}
            />
          ))}
          <View style={styles.paginationPanel}>
            <Pagination
              currentPage={pager.currentPage}
              totalPages={pager.totalPages}
              totalItems={filteredRequests.length}
              perPage={10}
              onPageChange={pager.setCurrentPage}
            />
          </View>
        </>
      ) : null}

      {rejectTarget ? (
        <RejectTravelRequestModal
          request={rejectTarget}
          onClose={() => setRejectTarget(null)}
          onUpdated={updateRequest}
        />
      ) : null}

      {revertTarget ? (
        <SendBackTravelRequestModal
          request={revertTarget}
          onClose={() => setRevertTarget(null)}
          onUpdated={updateRequest}
        />
      ) : null}

      {deleteTarget ? (
        <ConfirmDialog
          visible
          title="Delete Travel Request"
          message={`Delete the travel request to ${deleteTarget.destination}? This cannot be undone.`}
          confirmText="Delete"
          variant="danger"
          onConfirm={() => {
            void deleteRequest(deleteTarget);
          }}
          onClose={() => setDeleteTarget(null)}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background },
  redirecting: { flex: 1, backgroundColor: UI.background },
  content: { padding: 16, paddingBottom: 28 },
  pendingBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#fef9c3",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginBottom: 12,
  },
  pendingBadgeText: { fontSize: 12, fontWeight: "800", color: "#854d0e" },
  toolbarPanel: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e7ecef",
    padding: 14,
    gap: 10,
    marginBottom: 12,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "#bccac4",
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 44,
    backgroundColor: "#ffffff",
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: "#191c1d",
    paddingVertical: 6,
  },
  staffField: { marginBottom: 0 },
  filterActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  sortGroup: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  sortSelect: { flex: 1, minWidth: 0 },
  sortSelectTrigger: { width: "100%", height: 40 },
  sortLabel: { fontSize: 12, fontWeight: "700", color: "#64748b" },
  clearButton: {
    minHeight: 40,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  statePanel: {
    backgroundColor: "#ffffff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#e7ecef",
    padding: 12,
    marginBottom: 12,
  },
  paginationPanel: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e7ecef",
    overflow: "hidden",
    paddingHorizontal: 8,
    marginBottom: 4,
  },
});
