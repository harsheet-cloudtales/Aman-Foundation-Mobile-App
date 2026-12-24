import { LoadingState, ErrorNotice } from "@/components/ui/kit";
import { Pagination } from "@/components/ui/Pagination";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { WebDateField, WebSelectField } from "@/components/ui/FormFields";
import {
  FELLOW_PERFORMANCE_PAGE,
  observationDateKey,
  type FellowOption,
  type FellowPerformance,
  type RatingCategory,
} from "@/lib/observations";
import { observationsApi } from "@/lib/services/observations";
import { canDeleteObservationRecords, canManageObservations } from "@/lib/roles";
import { useAuth } from "@/lib/useAuth";
import { usePagination } from "@/lib/usePagination";
import { exportAoaToXlsx } from "@/lib/education/export";
import { errorMessage, formatDate } from "@/lib/format";
import { useToast } from "@/context/ToastContext";
import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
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
import {
  ActionButton,
  CardShell,
  ExpandToggle,
  OBS,
  TextAction,
} from "./shared";
import { PerformanceFormModal } from "./PerformanceFormModal";
import { RatingCategoriesModal } from "./RatingCategoriesModal";

type SortKey = "date" | "name" | "overallScore";

const SORT_OPTIONS = [
  { label: "Date (newest first)", value: "date:desc" },
  { label: "Date (oldest first)", value: "date:asc" },
  { label: "Fellow A–Z", value: "name:asc" },
  { label: "Fellow Z–A", value: "name:desc" },
  { label: "Overall score (high–low)", value: "overallScore:desc" },
  { label: "Overall score (low–high)", value: "overallScore:asc" },
];

function scoreText(record: FellowPerformance, category: RatingCategory): string {
  const value = record.ratings?.[category.key] ?? record[category.key];
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

export default function FellowPerformanceScreen() {
  const router = useRouter();
  const toast = useToast();
  const { user, isLoading, can } = useAuth();
  const role = user?.roleName || "";
  const canManage = canManageObservations(role);
  const canDelete = canDeleteObservationRecords(role);
  const pageAllowed = can(FELLOW_PERFORMANCE_PAGE);

  const [records, setRecords] = useState<FellowPerformance[]>([]);
  const [categories, setCategories] = useState<RatingCategory[]>([]);
  const [fellows, setFellows] = useState<FellowOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasLoadedRef = useRef(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({
    key: "date",
    dir: "desc",
  });
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [editingRecord, setEditingRecord] = useState<FellowPerformance | null>(null);
  const [showCategories, setShowCategories] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<FellowPerformance | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [performanceResult, fellowResult] = await Promise.allSettled([
        observationsApi.listFellowPerformances(),
        observationsApi.listFellows(),
      ]);

      // The web page ignores a failed /api/fellows response and still renders the
      // performance records, so keep the two requests independent here too.
      if (fellowResult.status === "fulfilled" && fellowResult.value.success) {
        setFellows(fellowResult.value.data || []);
      }

      if (performanceResult.status === "rejected") {
        setError(
          errorMessage(
            performanceResult.reason,
            "An error occurred while loading fellow performance records",
          ),
        );
      } else if (performanceResult.value.success) {
        setRecords(performanceResult.value.data || []);
        if (Array.isArray(performanceResult.value.categories)) {
          setCategories(performanceResult.value.categories);
        }
        hasLoadedRef.current = true;
      } else {
        setError(
          performanceResult.value.error || "Failed to load fellow performance records",
        );
      }
    } catch (err) {
      setError(
        errorMessage(err, "An error occurred while loading fellow performance records"),
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (isLoading || !user) return;
    if (!canManage) {
      router.replace("/profile");
    } else if (!pageAllowed) {
      router.replace("/");
    }
  }, [isLoading, user, canManage, pageAllowed, router]);

  useFocusEffect(
    useCallback(() => {
      if (canManage && pageAllowed) void load(hasLoadedRef.current);
    }, [canManage, pageAllowed, load]),
  );

  const filteredRecords = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return [...records]
      .filter((record) => {
        const name = record.fellow?.name || "";
        if (query && !name.toLowerCase().includes(query)) return false;

        if (dateFrom || dateTo) {
          const recordDate = observationDateKey(record.date);
          if (!recordDate) return false;
          if (dateFrom && recordDate < dateFrom) return false;
          if (dateTo && recordDate > dateTo) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const direction = sort.dir === "asc" ? 1 : -1;
        if (sort.key === "name") {
          return (a.fellow?.name || "").localeCompare(b.fellow?.name || "") * direction;
        }
        if (sort.key === "overallScore") {
          return ((Number(a.overallScore) || 0) - (Number(b.overallScore) || 0)) * direction;
        }
        return observationDateKey(a.date).localeCompare(observationDateKey(b.date)) * direction;
      });
  }, [records, searchQuery, dateFrom, dateTo, sort]);

  const {
    pageItems: pagedRecords,
    currentPage,
    setCurrentPage,
  } = usePagination(filteredRecords, 10);

  const hasFilters = Boolean(searchQuery || dateFrom || dateTo);

  const clearFilters = () => {
    setSearchQuery("");
    setDateFrom("");
    setDateTo("");
    setCurrentPage(1);
  };

  const openAddForm = () => {
    setEditingRecord(null);
    setShowForm(true);
  };

  const openEditForm = (record: FellowPerformance) => {
    setEditingRecord(record);
    setShowForm(true);
  };

  const handleSaved = () => {
    setShowForm(false);
    setEditingRecord(null);
    void load(true);
  };

  const confirmDelete = async (target: FellowPerformance) => {
    try {
      const response = await observationsApi.deleteFellowPerformance(target.id);
      if (response.success) {
        toast.success("Fellow performance deleted successfully!");
        setDeleteTarget(null);
        await load(true);
      } else {
        toast.error(response.error || "Failed to delete fellow performance");
      }
    } catch (err) {
      toast.error(errorMessage(err, "An error occurred while deleting the record"));
    }
  };

  const handleExport = async () => {
    if (!filteredRecords.length) {
      toast.error("No records to export.");
      return;
    }
    setExporting(true);
    try {
      const headers: string[] = ["Date", "Fellow Name", "Class Group", "Subject"];
      categories.forEach((category) => headers.push(category.label));
      headers.push("Overall Score", "Strength", "AOD", "Trend");

      const data = filteredRecords.map((record) => {
        const values: (string | number)[] = [
          formatDate(record.date),
          record.fellow?.name || "",
          record.classGroup || "",
          record.subject || "",
        ];
        categories.forEach((category) => {
          const value = record.ratings?.[category.key] ?? record[category.key] ?? "";
          values.push(value as string | number);
        });
        values.push(
          record.overallScore ?? "",
          record.strength || "",
          record.aod || "",
          record.trend || "",
        );
        return values;
      });
      const cols = headers.map((header) => ({
        wch:
          header === "Fellow Name" ||
          header === "Strength" ||
          header === "AOD" ||
          header === "Trend"
            ? 24
            : 14,
      }));

      await exportAoaToXlsx({
        rows: [headers, ...data],
        sheetName: "Fellow Performance",
        filename: `fellow_performance_export_${new Date().toISOString().split("T")[0]}.xlsx`,
        cols,
      });
    } catch (err) {
      console.error("Failed to export fellow performance records:", err);
      toast.error("Failed to export fellow performance records. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  if (isLoading || !user || !canManage || !pageAllowed) {
    return (
      <View style={styles.centerScreen}>
        <LoadingState label="Loading fellow performance..." />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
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
            colors={[OBS.primary]}
            tintColor={OBS.primary}
          />
        }
      >
        <Text style={styles.pageTitle}>Fellow Performance Tracking</Text>
        <Text style={styles.pageDescription}>
          Classroom observation scores and development notes for each fellow, listed by date.
        </Text>

        <View style={styles.headerActions}>
          <ActionButton
            title={exporting ? "Exporting..." : "Export"}
            icon="download"
            onPress={() => void handleExport()}
            variant="neutral"
            loading={exporting}
            disabled={exporting}
            compact
          />
          <ActionButton
            title="Manage Ratings"
            icon="tune"
            onPress={() => setShowCategories(true)}
            variant="neutral"
            compact
          />
          <ActionButton
            title="Add Fellow Performance"
            icon="add"
            onPress={openAddForm}
            variant="primary"
            compact
          />
        </View>

        <View style={styles.filterCard}>
          <Text style={styles.filterLabel}>Search by Fellow Name</Text>
          <View style={styles.searchRow}>
            <MaterialIcons name="search" size={20} color={OBS.onSurfaceVariant} />
            <TextInput
              value={searchQuery}
              onChangeText={(value) => {
                setSearchQuery(value);
                setCurrentPage(1);
              }}
              placeholder="Search fellow..."
              placeholderTextColor="#94a3b8"
              style={styles.searchInput}
              accessibilityLabel="Search by fellow name"
            />
          </View>

          <View style={styles.dateRow}>
            <WebDateField
              label="From"
              value={dateFrom}
              onChange={(value) => {
                setDateFrom(value);
                setCurrentPage(1);
              }}
              compact
              containerStyle={{ marginBottom: 0 }}
            />
            <WebDateField
              label="To"
              value={dateTo}
              onChange={(value) => {
                setDateTo(value);
                setCurrentPage(1);
              }}
              compact
              containerStyle={{ marginBottom: 0 }}
            />
          </View>

          <View style={styles.filterFooter}>
            <View style={{ flex: 1, minWidth: 150 }}>
              <WebSelectField
                label="Sort By"
                value={`${sort.key}:${sort.dir}`}
                options={SORT_OPTIONS}
                onChange={(value) => {
                  const [key, dir] = value.split(":") as [SortKey, "asc" | "desc"];
                  setSort({ key, dir });
                  setCurrentPage(1);
                }}
                searchable={false}
                presentation="inline"
                compact
                containerStyle={{ marginBottom: 0 }}
              />
            </View>
            {hasFilters ? (
              <TouchableOpacity onPress={clearFilters} style={styles.clearButton}>
                <Text style={styles.clearButtonText}>Clear</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}

        {loading && !records.length ? (
          <LoadingState label="Loading fellow performance..." />
        ) : (
          <>
            {pagedRecords.map((record) => {
              const expanded = expandedId === record.id;
              return (
                <CardShell key={record.id}>
                  <View style={styles.cardTop}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.rowName}>{record.fellow?.name || "—"}</Text>
                      <Text style={styles.rowMeta}>
                        {formatDate(record.date)} · {record.classGroup || "—"} ·{" "}
                        {record.subject || "—"}
                      </Text>
                    </View>
                    <View style={styles.scorePill}>
                      <Text style={styles.scorePillText}>{record.overallScore ?? "—"}</Text>
                    </View>
                  </View>

                  <View style={styles.infoList}>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>Strength</Text>
                      <Text style={styles.infoValue}>{record.strength || "—"}</Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>AOD</Text>
                      <Text style={styles.infoValue}>{record.aod || "—"}</Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>Trend</Text>
                      <Text style={styles.infoValue}>{record.trend || "—"}</Text>
                    </View>
                  </View>

                  {categories.length > 0 ? (
                    <>
                      <ExpandToggle
                        expanded={expanded}
                        label="View rating scores"
                        onPress={() => setExpandedId(expanded ? null : record.id)}
                      />
                      {expanded ? (
                        <View style={styles.detailsBox}>
                          <View style={styles.scoresGrid}>
                            {categories.map((category) => (
                              <View key={category.key} style={styles.scoreBlock}>
                                <Text style={styles.scoreLabel}>{category.label}</Text>
                                <Text style={styles.scoreValue}>
                                  {scoreText(record, category)}
                                </Text>
                              </View>
                            ))}
                          </View>
                        </View>
                      ) : null}
                    </>
                  ) : null}

                  <View style={styles.rowActions}>
                    <TextAction
                      label="Edit"
                      tone="primary"
                      onPress={() => openEditForm(record)}
                    />
                    {canDelete ? (
                      <TextAction
                        label="Delete"
                        tone="danger"
                        onPress={() => setDeleteTarget(record)}
                      />
                    ) : null}
                  </View>
                </CardShell>
              );
            })}

            {!loading && filteredRecords.length === 0 ? (
              <Text style={styles.emptyText}>
                {records.length === 0
                  ? "No fellow performance records found."
                  : "No records match your filters."}
              </Text>
            ) : null}

            {filteredRecords.length > 0 ? (
              <Pagination
                currentPage={currentPage}
                totalItems={filteredRecords.length}
                perPage={10}
                onPageChange={setCurrentPage}
              />
            ) : null}
          </>
        )}
      </ScrollView>

      {showForm ? (
        <PerformanceFormModal
          key={editingRecord?.id || "new-performance"}
          performance={editingRecord}
          fellows={fellows}
          categories={categories}
          onClose={() => {
            setShowForm(false);
            setEditingRecord(null);
          }}
          onSave={handleSaved}
        />
      ) : null}

      {showCategories ? (
        <RatingCategoriesModal
          categories={categories}
          onClose={() => setShowCategories(false)}
          onChanged={() => void load(true)}
        />
      ) : null}

      <ConfirmDialog
        visible={Boolean(deleteTarget)}
        title="Delete Fellow Performance"
        message="Are you sure you want to delete this fellow performance record? This action is permanent and cannot be undone."
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void confirmDelete(deleteTarget);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: OBS.surface },
  centerScreen: {
    flex: 1,
    backgroundColor: OBS.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  content: { padding: 16, paddingBottom: 30 },
  pageTitle: { fontSize: 25, fontWeight: "700", color: OBS.onSurface },
  pageDescription: {
    fontSize: 13.5,
    lineHeight: 20,
    color: OBS.onSurfaceVariant,
    marginTop: 6,
    marginBottom: 14,
  },
  headerActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    marginBottom: 14,
  },
  filterCard: {
    backgroundColor: OBS.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: OBS.surfaceContainerHighest,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    gap: 12,
    shadowColor: "#000000",
    shadowOpacity: 0.045,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  filterLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: OBS.onSurfaceVariant,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: -7,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: OBS.outlineVariant,
    borderRadius: 10,
    paddingHorizontal: 11,
    minHeight: 42,
  },
  searchInput: { flex: 1, fontSize: 14, color: OBS.onSurface, paddingVertical: 8 },
  dateRow: { gap: 10 },
  filterFooter: {
    flexDirection: "row",
    alignItems: "flex-end",
    flexWrap: "wrap",
    gap: 8,
  },
  clearButton: {
    borderWidth: 1,
    borderColor: OBS.outlineVariant,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginBottom: 0,
  },
  clearButtonText: { fontSize: 12, fontWeight: "600", color: OBS.onSurfaceVariant },

  cardTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  rowName: { fontSize: 15.5, fontWeight: "700", color: OBS.onSurface },
  rowMeta: { fontSize: 12, lineHeight: 17, color: OBS.onSurfaceVariant, marginTop: 4 },
  scorePill: {
    minWidth: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
    backgroundColor: "rgba(0,104,87,0.1)",
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  scorePillText: { fontSize: 12, fontWeight: "700", color: OBS.primary },
  infoList: { gap: 8, marginTop: 12 },
  infoRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  infoLabel: {
    width: 68,
    fontSize: 12,
    fontWeight: "600",
    color: OBS.onSurfaceVariant,
  },
  infoValue: { flex: 1, fontSize: 12, lineHeight: 17, color: OBS.onSurface },
  detailsBox: {
    marginTop: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: OBS.surfaceContainerHigh,
    backgroundColor: "rgba(243,244,245,0.5)",
    padding: 12,
  },
  scoresGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  scoreBlock: { width: "47%" },
  scoreLabel: {
    fontSize: 10.5,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.4,
    color: OBS.onSurfaceVariant,
  },
  scoreValue: { fontSize: 13.5, fontWeight: "600", color: OBS.onSurface, marginTop: 2 },
  rowActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 16,
    borderTopWidth: 1,
    borderTopColor: OBS.surfaceContainerHigh,
    marginTop: 14,
    paddingTop: 12,
  },
  emptyText: {
    textAlign: "center",
    fontSize: 13,
    color: OBS.onSurfaceVariant,
    paddingVertical: 28,
  },
});
