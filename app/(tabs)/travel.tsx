import { NewTravelRequestModal } from "@/components/travel/NewTravelRequestModal";
import { ResubmitTravelRequestModal } from "@/components/travel/ResubmitTravelRequestModal";
import { SubmitExpensesModal } from "@/components/travel/SubmitExpensesModal";
import { TravelActionButton } from "@/components/travel/TravelActionButton";
import { TravelRequestRow } from "@/components/travel/TravelRequestRow";
import { CompactSelect } from "@/components/ui/CompactSelect";
import {
  EmptyState,
  ErrorNotice,
  LoadingState,
  PageHeader,
  UI,
} from "@/components/ui/kit";
import { Pagination } from "@/components/ui/Pagination";
import { errorMessage } from "@/lib/format";
import { isAdminRole } from "@/lib/roles";
import {
  TRAVEL_SORT_OPTIONS,
  travelApi,
  type TravelRequest,
} from "@/lib/services/travel";
import { usePagination } from "@/lib/usePagination";
import { useAuth } from "@/lib/useAuth";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

/**
 * Self-service Travel Requests page, mirroring aman_foundation/src/app/travel.
 * Actions are handled inline on the list; there is no separate detail route.
 */
export default function TravelScreen() {
  const router = useRouter();
  const { user, can, isInitializing } = useAuth();
  const isAdmin = isAdminRole(user?.roleName);
  const canRead = !isAdmin && can("travel", "READ");
  const canWrite = canRead && can("travel", "WRITE");

  const [requests, setRequests] = useState<TravelRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState("newest");

  const [newOpen, setNewOpen] = useState(false);
  const [resubmitTarget, setResubmitTarget] = useState<TravelRequest | null>(null);
  const [expenseTarget, setExpenseTarget] = useState<TravelRequest | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const response = await travelApi.list("mine");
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

  const sortedRequests = useMemo(() => {
    const list = [...requests];
    switch (sortBy) {
      case "oldest":
        return list.sort(
          (a, b) =>
            new Date(a.createdAt || 0).getTime() -
            new Date(b.createdAt || 0).getTime(),
        );
      case "travelDate":
        return list.sort(
          (a, b) =>
            new Date(a.startDate || 0).getTime() -
            new Date(b.startDate || 0).getTime(),
        );
      case "destination":
        return list.sort((a, b) =>
          (a.destination || "").localeCompare(b.destination || ""),
        );
      default:
        return list.sort(
          (a, b) =>
            new Date(b.createdAt || 0).getTime() -
            new Date(a.createdAt || 0).getTime(),
        );
    }
  }, [requests, sortBy]);

  const pager = usePagination(sortedRequests, 10);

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
        title="Travel Requests"
        subtitle="Submit and manage your travel requests."
      />

      {canWrite ? (
        <TravelActionButton
          title="New Travel Request"
          icon="add"
          onPress={() => setNewOpen(true)}
          style={styles.newButton}
        />
      ) : null}

      <View style={styles.toolbarPanel}>
        <Text style={styles.countText}>
          {requests.length} request{requests.length === 1 ? "" : "s"}
        </Text>
        <View style={styles.sortRow}>
          <Text style={styles.sortLabel}>Sort</Text>
          <CompactSelect
            value={sortBy}
            options={TRAVEL_SORT_OPTIONS}
            onChange={setSortBy}
            style={{ width: 148 }}
          />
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

      {!loading && !error && requests.length === 0 ? (
        <View style={styles.statePanel}>
          <EmptyState
            icon="flight"
            title="No travel requests yet."
            message="Submit a new travel request to get started."
          />
        </View>
      ) : null}

      {!loading && !error && sortedRequests.length > 0 ? (
        <>
          {pager.pageItems.map((request) => (
            <TravelRequestRow
              key={request.id}
              request={request}
              variant="mine"
              canWrite={canWrite}
              onResubmit={() => setResubmitTarget(request)}
              onExpense={() => setExpenseTarget(request)}
            />
          ))}
          <View style={styles.paginationPanel}>
            <Pagination
              currentPage={pager.currentPage}
              totalPages={pager.totalPages}
              totalItems={sortedRequests.length}
              perPage={10}
              onPageChange={pager.setCurrentPage}
            />
          </View>
        </>
      ) : null}

      {newOpen ? (
        <NewTravelRequestModal
          onClose={() => setNewOpen(false)}
          onCreated={(request) => {
            setRequests((current) => [request, ...current]);
          }}
        />
      ) : null}

      {resubmitTarget ? (
        <ResubmitTravelRequestModal
          request={resubmitTarget}
          onClose={() => setResubmitTarget(null)}
          onResubmitted={() => {
            void load(true);
          }}
        />
      ) : null}

      {expenseTarget ? (
        <SubmitExpensesModal
          request={expenseTarget}
          onClose={() => setExpenseTarget(null)}
          onSubmitted={() => {
            void load(true);
          }}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background },
  redirecting: { flex: 1, backgroundColor: UI.background },
  content: { padding: 16, paddingBottom: 28 },
  newButton: {
    alignSelf: "stretch",
    borderRadius: 999,
    minHeight: 46,
    paddingHorizontal: 18,
    marginBottom: 12,
    shadowColor: "#0f172a",
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  toolbarPanel: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e7ecef",
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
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
  countText: { fontSize: 13, fontWeight: "700", color: "#475569" },
  sortRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  sortLabel: { fontSize: 12, fontWeight: "700", color: "#64748b" },
});
