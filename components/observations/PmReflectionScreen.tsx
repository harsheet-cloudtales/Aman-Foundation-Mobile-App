import { LoadingState, ErrorNotice } from "@/components/ui/kit";
import { Pagination } from "@/components/ui/Pagination";
import {
  CATEGORY_COUNT,
  COMPETENCY_CATEGORIES,
  DEFAULT_MATRIX_COLOR,
  LEVELS,
  LEVEL_ABBR,
  MATRIX_HEADERS,
  PM_REFLECTION_PAGE,
  levelStyle,
  matrixColorName,
  observationDateKey,
  type PmReflection,
  type PmReflectionRow,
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
import { PmReflectionFormModal } from "./PmReflectionFormModal";
import { PmReflectionHistoryModal } from "./PmReflectionHistoryModal";

type SortKey = "name" | "date";

export default function PmReflectionScreen() {
  const router = useRouter();
  const toast = useToast();
  const { user, isLoading, can } = useAuth();
  const role = user?.roleName || "";
  const canManage = canManageObservations(role);
  const canDelete = canDeleteObservationRecords(role);
  const pageAllowed = can(PM_REFLECTION_PAGE);

  const [rows, setRows] = useState<PmReflectionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasLoadedRef = useRef(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({
    key: "name",
    dir: "asc",
  });
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const [historyFellow, setHistoryFellow] = useState<PmReflectionRow | null>(null);
  const [formState, setFormState] = useState<{
    fellowId: string;
    reflection: PmReflection | null;
    returnToHistory: PmReflectionRow | null;
  } | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const response = await observationsApi.listPmReflections();
      if (response.success) {
        setRows(response.data || []);
        hasLoadedRef.current = true;
      } else {
        setError(response.error || "Failed to load PM reflections");
      }
    } catch (err) {
      setError(errorMessage(err, "An error occurred while loading PM reflections"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (isLoading || !user) return;
    if (!canManage) {
      router.replace("/education_fellows_module");
    } else if (!pageAllowed) {
      router.replace("/");
    }
  }, [isLoading, user, canManage, pageAllowed, router]);

  useFocusEffect(
    useCallback(() => {
      if (canManage && pageAllowed) void load(hasLoadedRef.current);
    }, [canManage, pageAllowed, load]),
  );

  const filteredRows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return [...rows]
      .filter((row) => {
        if (!query) return true;
        return (row.name || "").toLowerCase().includes(query);
      })
      .sort((a, b) => {
        const direction = sort.dir === "asc" ? 1 : -1;
        if (sort.key === "date") {
          return observationDateKey(a.latestReflection?.date).localeCompare(
            observationDateKey(b.latestReflection?.date),
          ) * direction;
        }
        return (a.name || "").localeCompare(b.name || "") * direction;
      });
  }, [rows, searchQuery, sort]);

  const {
    pageItems: pagedRows,
    currentPage,
    setCurrentPage,
  } = usePagination(filteredRows, 10);

  const toggleSort = (key: SortKey) => {
    setSort((current) => ({
      key,
      dir: current.key === key && current.dir === "asc" ? "desc" : "asc",
    }));
    setCurrentPage(1);
  };

  const openAddForm = (fellowId: string, returnToHistory: PmReflectionRow | null = null) => {
    setFormState({ fellowId, reflection: null, returnToHistory });
  };

  const openEditForm = (
    fellowId: string,
    reflection: PmReflection,
    returnToHistory: PmReflectionRow | null = null,
  ) => {
    setFormState({ fellowId, reflection, returnToHistory });
  };

  const closeForm = () => {
    const returnToHistory = formState?.returnToHistory || null;
    setFormState(null);
    if (returnToHistory) setHistoryFellow(returnToHistory);
  };

  const handleSaved = () => {
    const returnToHistory = formState?.returnToHistory || null;
    setFormState(null);
    void load(true);
    if (returnToHistory) setHistoryFellow(returnToHistory);
  };

  const handleExport = async () => {
    if (!rows.length) {
      toast.error("No records to export.");
      return;
    }
    setExporting(true);
    try {
      const competencyCols = COMPETENCY_CATEGORIES.length * CATEGORY_COUNT;
      const matrixCols = MATRIX_HEADERS.length;
      const totalCols = 1 + competencyCols + matrixCols + 1;
      const parentRow: string[] = new Array(totalCols).fill("");
      const childRow: string[] = new Array(totalCols).fill("");

      parentRow[0] = "Fellow";
      COMPETENCY_CATEGORIES.forEach((category, categoryIndex) => {
        parentRow[1 + categoryIndex * CATEGORY_COUNT] = category.label;
      });
      const matrixStart = 1 + competencyCols;
      parentRow[matrixStart] = "Skill / Will Competency";
      const notesCol = totalCols - 1;
      parentRow[notesCol] = "Notes";

      COMPETENCY_CATEGORIES.forEach((category, categoryIndex) => {
        for (let index = 1; index <= CATEGORY_COUNT; index += 1) {
          childRow[1 + categoryIndex * CATEGORY_COUNT + (index - 1)] = `${category.prefix}${index}`;
        }
      });
      MATRIX_HEADERS.forEach((header, index) => {
        childRow[matrixStart + index] = header.label;
      });

      const data = rows.map((row) => {
        const reflection = row.latestReflection;
        const values: string[] = [row.name || ""];
        COMPETENCY_CATEGORIES.forEach((category) => {
          for (let index = 1; index <= CATEGORY_COUNT; index += 1) {
            values.push(reflection?.responses?.[`${category.prefix}${index}`] || "");
          }
        });
        MATRIX_HEADERS.forEach((header) => {
          values.push(matrixColorName(reflection?.matrix?.[header.key]));
        });
        values.push(reflection?.notes || "");
        return values;
      });

      const merges = [
        { s: { r: 0, c: 0 }, e: { r: 1, c: 0 } },
        ...COMPETENCY_CATEGORIES.map((category, categoryIndex) => ({
          s: { r: 0, c: 1 + categoryIndex * CATEGORY_COUNT },
          e: {
            r: 0,
            c: 1 + categoryIndex * CATEGORY_COUNT + CATEGORY_COUNT - 1,
          },
        })),
        {
          s: { r: 0, c: matrixStart },
          e: { r: 0, c: matrixStart + matrixCols - 1 },
        },
        { s: { r: 0, c: notesCol }, e: { r: 1, c: notesCol } },
      ];
      const cols = new Array(totalCols)
        .fill(null)
        .map((_, index) => ({ wch: index === 0 || index === notesCol ? 24 : 10 }));

      await exportAoaToXlsx({
        rows: [parentRow, childRow, ...data],
        sheetName: "PM Reflection",
        filename: `pm_reflection_${new Date().toISOString().split("T")[0]}.xlsx`,
        merges,
        cols,
      });
    } catch (err) {
      console.error("Failed to export PM reflections:", err);
      toast.error("Failed to export PM reflections. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  if (isLoading || !user || !canManage || !pageAllowed) {
    return (
      <View style={styles.centerScreen}>
        <LoadingState label="Loading PM reflections..." />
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
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => router.push("/education_fellows_module")}
          style={styles.backLink}
          hitSlop={6}
        >
          <MaterialIcons name="arrow-back" size={16} color="#64748b" />
          <Text style={styles.backLinkText}>BACK TO FELLOWS</Text>
        </TouchableOpacity>

        <View style={styles.titleRow}>
          <Text style={styles.pageTitle}>PM Reflection</Text>
          <ActionButton
            title={exporting ? "Exporting..." : "Export"}
            icon="download"
            onPress={() => void handleExport()}
            variant="primary"
            loading={exporting}
            disabled={exporting}
            compact
          />
        </View>
        <Text style={styles.pageDescription}>
          Latest Leadership Development Journey Conversation reflection for each fellow. Use the
          actions to edit the latest reflection, add a new dated reflection, or review the full
          history.
        </Text>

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
          {searchQuery ? (
            <TouchableOpacity
              onPress={() => {
                setSearchQuery("");
                setCurrentPage(1);
              }}
              style={styles.clearButton}
            >
              <Text style={styles.clearButtonText}>Clear</Text>
            </TouchableOpacity>
          ) : null}

          <View style={styles.sortRow}>
            <Text style={styles.sortLabel}>SORT</Text>
            <TouchableOpacity onPress={() => toggleSort("name")} style={styles.sortChip}>
              <Text style={styles.sortChipText}>Fellow</Text>
              <MaterialIcons
                name={
                  sort.key === "name"
                    ? sort.dir === "asc"
                      ? "arrow-upward"
                      : "arrow-downward"
                    : "unfold-more"
                }
                size={15}
                color={OBS.onSurfaceVariant}
              />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => toggleSort("date")} style={styles.sortChip}>
              <Text style={styles.sortChipText}>Reflection date</Text>
              <MaterialIcons
                name={
                  sort.key === "date"
                    ? sort.dir === "asc"
                      ? "arrow-upward"
                      : "arrow-downward"
                    : "unfold-more"
                }
                size={15}
                color={OBS.onSurfaceVariant}
              />
            </TouchableOpacity>
          </View>

          <View style={styles.legendRow}>
            <Text style={styles.legendLabel}>RATING LEGEND:</Text>
            {LEVELS.map((level) => {
              const palette = levelStyle(level);
              return (
                <View key={level} style={styles.legendItem}>
                  <View style={[styles.legendBadge, { backgroundColor: palette.bg }]}>
                    <Text style={[styles.legendBadgeText, { color: palette.fg }]}>
                      {LEVEL_ABBR[level]}
                    </Text>
                  </View>
                  <Text style={styles.legendText}>{level}</Text>
                </View>
              );
            })}
          </View>
        </View>

        {error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}

        {loading && !rows.length ? (
          <LoadingState label="Loading PM reflections..." />
        ) : (
          <>
            {pagedRows.map((row) => {
              const reflection = row.latestReflection;
              const expanded = expandedId === row.id;
              return (
                <CardShell key={row.id}>
                  <Text style={styles.rowName}>{row.name}</Text>
                  <Text style={styles.rowDate}>
                    {reflection?.date ? formatDate(reflection.date) : "No reflection yet"}
                  </Text>

                  {reflection ? (
                    <>
                      <ExpandToggle
                        expanded={expanded}
                        label="View competency ratings"
                        onPress={() => setExpandedId(expanded ? null : row.id)}
                      />
                      {expanded ? (
                        <View style={styles.detailsBox}>
                          <View style={styles.competencyGrid}>
                            {COMPETENCY_CATEGORIES.map((category) => (
                              <View key={category.key} style={styles.competencyBlock}>
                                <Text style={styles.competencyLabel}>{category.label}</Text>
                                <View style={styles.levelBadgeRow}>
                                  {Array.from({ length: CATEGORY_COUNT }, (_, index) => {
                                    const key = `${category.prefix}${index + 1}`;
                                    const level = reflection.responses?.[key];
                                    const palette = levelStyle(level);
                                    return (
                                      <View
                                        key={key}
                                        style={[
                                          styles.levelBadge,
                                          { backgroundColor: palette.bg },
                                        ]}
                                      >
                                        <Text
                                          style={[
                                            styles.levelBadgeText,
                                            { color: palette.fg },
                                          ]}
                                        >
                                          {category.prefix}
                                          {index + 1} {level ? LEVEL_ABBR[level] : "—"}
                                        </Text>
                                      </View>
                                    );
                                  })}
                                </View>
                              </View>
                            ))}
                          </View>
                          <View>
                            <Text style={styles.competencyLabel}>SKILL / WILL</Text>
                            <View style={styles.matrixGrid}>
                              {MATRIX_HEADERS.map((header) => (
                                <View key={header.key} style={styles.matrixItem}>
                                  <View
                                    style={[
                                      styles.matrixDot,
                                      {
                                        backgroundColor:
                                          reflection.matrix?.[header.key] ||
                                          DEFAULT_MATRIX_COLOR,
                                      },
                                    ]}
                                  />
                                  <Text style={styles.matrixItemText}>{header.label}</Text>
                                </View>
                              ))}
                            </View>
                          </View>
                        </View>
                      ) : null}
                      {reflection.notes ? (
                        <Text style={styles.notes}>{reflection.notes}</Text>
                      ) : null}
                    </>
                  ) : null}

                  <View style={styles.rowActions}>
                    <TextAction
                      label="Edit latest"
                      tone="primary"
                      disabled={!reflection}
                      onPress={() => {
                        if (reflection) openEditForm(row.id, reflection);
                      }}
                    />
                    <TextAction
                      label="Add new"
                      onPress={() => openAddForm(row.id)}
                    />
                    <TextAction
                      label="History"
                      disabled={!reflection}
                      onPress={() => setHistoryFellow(row)}
                    />
                  </View>
                </CardShell>
              );
            })}

            {!loading && filteredRows.length === 0 ? (
              <Text style={styles.emptyText}>
                {rows.length === 0
                  ? "No fellows found."
                  : "No fellows match your search."}
              </Text>
            ) : null}

            {filteredRows.length > 0 ? (
              <Pagination
                currentPage={currentPage}
                totalItems={filteredRows.length}
                perPage={10}
                onPageChange={setCurrentPage}
              />
            ) : null}
          </>
        )}
      </ScrollView>

      {historyFellow ? (
        <PmReflectionHistoryModal
          key={historyFellow.id}
          fellow={historyFellow}
          canDelete={canDelete}
          onClose={() => setHistoryFellow(null)}
          onAddNew={() => {
            const fellow = historyFellow;
            setHistoryFellow(null);
            openAddForm(fellow.id, fellow);
          }}
          onEdit={(reflection) => {
            const fellow = historyFellow;
            setHistoryFellow(null);
            openEditForm(fellow.id, reflection, fellow);
          }}
          onChanged={() => void load(true)}
        />
      ) : null}

      {formState ? (
        <PmReflectionFormModal
          key={`${formState.fellowId}-${formState.reflection?.id || "new"}`}
          fellowId={formState.fellowId}
          reflection={formState.reflection}
          onClose={closeForm}
          onSave={handleSaved}
        />
      ) : null}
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
  backLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    alignSelf: "flex-start",
    marginBottom: 10,
    paddingVertical: 2,
  },
  backLinkText: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    color: "#64748b",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  pageTitle: { flex: 1, fontSize: 25, fontWeight: "700", color: OBS.onSurface },
  pageDescription: {
    fontSize: 13.5,
    lineHeight: 20,
    color: OBS.onSurfaceVariant,
    marginTop: 6,
    marginBottom: 16,
  },
  filterCard: {
    backgroundColor: OBS.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: OBS.surfaceContainerHighest,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    padding: 14,
    marginBottom: 12,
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
    marginBottom: 5,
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
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: OBS.onSurface,
    paddingVertical: 8,
  },
  clearButton: {
    alignSelf: "flex-start",
    marginTop: 10,
    borderWidth: 1,
    borderColor: OBS.outlineVariant,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  clearButtonText: { fontSize: 12, fontWeight: "600", color: OBS.onSurfaceVariant },
  sortRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },
  sortLabel: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.6,
    color: OBS.onSurfaceVariant,
  },
  sortChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: OBS.surfaceContainerHighest,
    backgroundColor: OBS.surfaceContainerLow,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  sortChipText: { fontSize: 11.5, fontWeight: "600", color: OBS.onSurfaceVariant },
  legendRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },
  legendLabel: {
    fontSize: 10.5,
    fontWeight: "700",
    color: OBS.onSurfaceVariant,
    letterSpacing: 0.4,
  },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  legendBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  legendBadgeText: { fontSize: 10, fontWeight: "700" },
  legendText: { fontSize: 10.5, color: OBS.onSurfaceVariant },

  rowName: { fontSize: 15.5, fontWeight: "700", color: OBS.onSurface },
  rowDate: { fontSize: 12, color: OBS.onSurfaceVariant, marginTop: 4 },
  detailsBox: {
    marginTop: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: OBS.surfaceContainerHigh,
    backgroundColor: "rgba(243,244,245,0.5)",
    padding: 12,
    gap: 14,
  },
  competencyGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  competencyBlock: { width: "47%" },
  competencyLabel: {
    fontSize: 10.5,
    fontWeight: "700",
    color: OBS.onSurfaceVariant,
    textTransform: "uppercase",
    letterSpacing: 0.4,
    marginBottom: 5,
  },
  levelBadgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  levelBadge: { borderRadius: 999, paddingHorizontal: 5, paddingVertical: 2 },
  levelBadgeText: { fontSize: 10, fontWeight: "700" },
  matrixGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  matrixItem: {
    width: "47%",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  matrixDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.1)",
  },
  matrixItemText: { fontSize: 10.5, fontWeight: "600", color: OBS.onSurfaceVariant },
  notes: {
    fontSize: 12,
    lineHeight: 18,
    color: OBS.onSurfaceVariant,
    marginTop: 12,
  },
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
