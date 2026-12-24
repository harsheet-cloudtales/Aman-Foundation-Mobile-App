import { Pagination } from "@/components/ui/Pagination";
import { ErrorNotice, LoadingState } from "@/components/ui/kit";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import { useAuth } from "@/lib/useAuth";
import { usePagination } from "@/lib/usePagination";
import {
  buildInstitutionPayload,
  exportFilenameFor,
  filterInstitutions,
  INSTITUTION_CONFIG,
  institutionExportRows,
  locationSegments,
  sortInstitutionsByName,
  type InstitutionFormState,
  type InstitutionKind,
  type InstitutionRecord,
} from "@/lib/education/institutions";
import { exportRowsToXlsx } from "@/lib/education/export";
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
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EducationSelect } from "./EducationSelect";
import { InstitutionFormModal } from "./InstitutionFormModal";
import { InstitutionListCard } from "./InstitutionListCard";
import { EDU, EDU_SHADOW } from "./educationTheme";

const ITEMS_PER_PAGE = 10;

type ToastTone = "success" | "error" | "info";

export default function InstitutionDirectoryScreen({
  kind,
}: {
  kind: InstitutionKind;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { can } = useAuth();
  const config = INSTITUTION_CONFIG[kind];
  const isSchool = kind === "school";

  const [items, setItems] = useState<InstitutionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedLocation, setSelectedLocation] = useState("All");

  const [showAddModal, setShowAddModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const [toast, setToast] = useState<{ message: string; tone: ToastTone } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadRequestRef = useRef(0);

  const notify = useCallback((message: string, tone: ToastTone = "info") => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, tone });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3500);
  }, []);

  useEffect(
    () => () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    },
    [],
  );

  const load = useCallback(
    async (silent = false) => {
      const requestId = loadRequestRef.current + 1;
      loadRequestRef.current = requestId;
      if (!silent) setLoading(true);
      setError(null);
      try {
        const response = await api.get<{
          success: boolean;
          data?: InstitutionRecord[];
        }>(config.endpoint);
        if (loadRequestRef.current !== requestId) return;
        setItems(response.data || []);
      } catch (err) {
        if (loadRequestRef.current !== requestId) return;
        setError(
          errorMessage(
            err,
            `Could not load ${isSchool ? "schools" : "centres"}.`,
          ),
        );
      } finally {
        if (loadRequestRef.current === requestId) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [config.endpoint, isSchool],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // Reset filters if the same screen instance ever changes kind.
  useEffect(() => {
    setSearchQuery("");
    setSelectedLocation("All");
    setShowAddModal(false);
  }, [kind]);

  const locationOptions = useMemo(() => locationSegments(items), [items]);

  const locationSelectOptions = useMemo(
    () => [
      { label: "All Locations", value: "All" },
      ...locationOptions.map((location) => ({
        label: location,
        value: location,
      })),
    ],
    [locationOptions],
  );

  const filteredItems = useMemo(
    () =>
      sortInstitutionsByName(
        filterInstitutions(items, kind, searchQuery, selectedLocation),
      ),
    [items, kind, searchQuery, selectedLocation],
  );

  const pager = usePagination(filteredItems, ITEMS_PER_PAGE);
  const { setCurrentPage } = pager;
  const showInitialLoading = loading && items.length === 0;

  const stats = useMemo(
    () => ({
      total: items.length,
      students: items.reduce((sum, item) => sum + Number(item.enrolled ?? 0), 0),
      programs: items.reduce(
        (sum, item) =>
          sum +
          (typeof item.programs === "number"
            ? item.programs
            : Number((item.programs as { length?: number } | null)?.length || 0)),
        0,
      ),
      teachers: items.reduce(
        (sum, item) => sum + (Number(item.totalTeachers) || 0),
        0,
      ),
    }),
    [items],
  );

  const statCards = [
    {
      label: config.totalLabel,
      value: stats.total.toLocaleString(),
      icon: config.totalIcon,
      accent: false,
    },
    {
      label: "Aman Students",
      value: stats.students.toLocaleString(),
      icon: "groups",
      accent: true,
    },
    {
      label: "Total Programs",
      value: stats.programs.toLocaleString(),
      icon: "campaign",
      accent: false,
    },
    {
      label: "Total Teachers",
      value: stats.teachers.toLocaleString(),
      icon: "badge",
      accent: false,
    },
  ];

  const handleExport = async () => {
    if (filteredItems.length === 0) {
      notify(
        `No ${config.partnerNoun} records to export.`,
        "info",
      );
      return;
    }
    try {
      await exportRowsToXlsx({
        rows: institutionExportRows(filteredItems, kind),
        sheetName: config.exportSheet,
        filename: exportFilenameFor(kind),
      });
    } catch (err) {
      notify(
        errorMessage(err, `Failed to export ${isSchool ? "schools" : "centres"}. Please try again.`),
        "error",
      );
    }
  };

  const handleCreate = async (form: InstitutionFormState) => {
    setSaving(true);
    setServerError(null);
    try {
      await api.post(config.endpoint, buildInstitutionPayload(kind, form));
      setShowAddModal(false);
      await load(true);
      notify(
        isSchool
          ? "School added successfully"
          : "After school centre added successfully",
        "success",
      );
    } catch (err) {
      setServerError(
        errorMessage(
          err,
          `Failed to add ${isSchool ? "school" : "centre"}. Please try again.`,
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const canAdd = can(config.permissionPage, "WRITE");

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 24) + 72 },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load(true);
            }}
            colors={[EDU.primary]}
            tintColor={EDU.primary}
          />
        }
      >
        <TouchableOpacity
          style={styles.backLink}
          onPress={() => router.push("/education_management_hub" as never)}
          activeOpacity={0.7}
        >
          <MaterialIcons name="arrow-back" size={16} color={EDU.slate500} />
          <Text style={styles.backLinkText}>Back to Education Hub</Text>
        </TouchableOpacity>

        <View style={styles.header}>
          <View>
            <Text style={styles.pageTitle}>{config.title}</Text>
            <Text style={styles.pageDescription}>{config.description}</Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => void handleExport()}
              style={styles.exportButton}
              accessibilityRole="button"
              accessibilityLabel={`Export ${config.partnerNounPlural}`}
            >
              <MaterialIcons name="download" size={17} color={EDU.onSurface} />
              <Text style={styles.exportButtonText}>Export</Text>
            </TouchableOpacity>
            {canAdd ? (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => {
                  setServerError(null);
                  setShowAddModal(true);
                }}
                style={styles.addButton}
                accessibilityRole="button"
                accessibilityLabel={config.addLabel}
              >
                <MaterialIcons name="add" size={17} color="#ffffff" />
                <Text style={styles.addButtonText}>{config.addLabel}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <View style={styles.statsGrid}>
          {statCards.map((stat) => (
            <View key={stat.label} style={styles.statCard}>
              <View style={styles.statLabelRow}>
                <MaterialIcons
                  name={stat.icon as never}
                  size={16}
                  color={EDU.primary}
                />
                <Text style={styles.statLabel}>{stat.label}</Text>
              </View>
              <Text
                style={[
                  styles.statValue,
                  stat.accent && { color: EDU.primary },
                ]}
              >
                {stat.value}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.panel}>
          <View style={styles.panelHeader}>
            <View style={styles.searchRow}>
              <MaterialIcons
                name="search"
                size={18}
                color={EDU.onSurfaceVariant}
              />
              <TextInput
                value={searchQuery}
                onChangeText={(value) => {
                  setSearchQuery(value);
                  setCurrentPage(1);
                }}
                placeholder={config.searchPlaceholder}
                placeholderTextColor="rgba(61,73,69,0.7)"
                style={styles.searchInput}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
              />
            </View>

            <EducationSelect
              value={selectedLocation}
              options={locationSelectOptions}
              onChange={(value) => {
                setSelectedLocation(value);
                setCurrentPage(1);
              }}
              title="Filter by location"
              searchable
              searchPlaceholder="Search locations..."
              emptyText="No locations found"
              placeholder="All Locations"
              variant="pill"
            />

            <Text style={styles.countText}>
              {filteredItems.length} of {items.length} {config.partnerNounPlural}
            </Text>
          </View>

          <View style={styles.dataArea}>
            {error ? (
              <View style={styles.stateBox}>
                <ErrorNotice message={error} onRetry={() => void load()} />
              </View>
            ) : null}

            {showInitialLoading ? (
              <LoadingState
                label={`Loading ${config.partnerNounPlural}...`}
              />
            ) : null}

            {!loading && !error && filteredItems.length === 0 ? (
              <Text style={styles.emptyText}>{config.emptyText}</Text>
            ) : null}

            {!showInitialLoading
              ? pager.pageItems.map((item) => (
                  <InstitutionListCard
                    key={item.id}
                    item={item}
                    kind={kind}
                    onOpen={(record) =>
                      router.push(`${config.detailPrefix}/${record.id}` as never)
                    }
                  />
                ))
              : null}
          </View>

          <Pagination
            currentPage={pager.currentPage}
            totalPages={pager.totalPages}
            totalItems={pager.totalItems}
            perPage={ITEMS_PER_PAGE}
            onPageChange={pager.setCurrentPage}
          />
        </View>
      </ScrollView>

      <InstitutionFormModal
        visible={showAddModal}
        kind={kind}
        mode="create"
        saving={saving}
        serverError={serverError}
        onClose={() => {
          if (saving) return;
          setShowAddModal(false);
          setServerError(null);
        }}
        onSubmit={handleCreate}
      />

      {toast ? (
        <View
          pointerEvents="none"
          style={[
            styles.toastWrap,
            { bottom: Math.max(insets.bottom, 16) + 64 },
          ]}
        >
          <View style={styles.toast}>
            <MaterialIcons
              name={
                toast.tone === "success"
                  ? "check-circle"
                  : toast.tone === "error"
                    ? "error-outline"
                    : "info-outline"
              }
              size={18}
              color={
                toast.tone === "success"
                  ? "#7cf8da"
                  : toast.tone === "error"
                    ? "#ffdad6"
                    : "#ffffff"
              }
            />
            <Text style={styles.toastText}>{toast.message}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: EDU.surface },
  screen: { flex: 1, backgroundColor: EDU.surface },
  content: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 96,
  },
  backLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
    marginBottom: 12,
  },
  backLinkText: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: "700",
    letterSpacing: 1.1,
    textTransform: "uppercase",
    color: EDU.slate500,
  },
  header: { marginBottom: 20, gap: 16 },
  pageTitle: {
    fontSize: 24,
    lineHeight: 29,
    fontWeight: "700",
    letterSpacing: -0.24,
    color: EDU.onSurface,
  },
  pageDescription: {
    marginTop: 4,
    fontSize: 14,
    lineHeight: 22,
    color: EDU.onSurfaceVariant,
  },
  headerActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  exportButton: {
    minHeight: 38,
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainer,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.1)",
  },
  exportButtonText: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: "600",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: EDU.onSurface,
  },
  addButton: {
    minHeight: 38,
    borderRadius: 999,
    backgroundColor: EDU.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    shadowColor: EDU.primary,
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  addButtonText: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: "600",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: "#ffffff",
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 20,
  },
  statCard: {
    width: "48%",
    flexGrow: 1,
    backgroundColor: EDU.surfaceContainerLow,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.1)",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  statLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  statLabel: {
    flex: 1,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "500",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  statValue: {
    marginTop: 4,
    fontSize: 24,
    lineHeight: 26.4,
    fontWeight: "700",
    letterSpacing: -0.24,
    color: EDU.onSurface,
  },
  panel: {
    borderRadius: 12,
    backgroundColor: EDU.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.1)",
    overflow: "hidden",
    ...EDU_SHADOW,
  },
  panelHeader: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: EDU.surfaceContainer,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 38,
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainer,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    paddingLeft: 12,
    paddingRight: 14,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: EDU.onSurface,
    paddingVertical: 8,
  },
  countText: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "500",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  dataArea: { paddingTop: 0 },
  stateBox: { paddingHorizontal: 16, paddingTop: 16 },
  emptyText: {
    paddingHorizontal: 16,
    paddingVertical: 40,
    textAlign: "center",
    fontSize: 14,
    lineHeight: 20,
    color: EDU.onSurfaceVariant,
  },
  toastWrap: {
    position: "absolute",
    left: 16,
    right: 16,
    alignItems: "center",
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#2e3132",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    maxWidth: "100%",
    shadowColor: "#000000",
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  toastText: { flexShrink: 1, color: "#ffffff", fontSize: 12.5, fontWeight: "600" },
});
