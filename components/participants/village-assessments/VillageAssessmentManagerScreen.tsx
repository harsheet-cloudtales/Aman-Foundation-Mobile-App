import {
  EDU,
  EDU_SHADOW,
  EDU_SHADOW_LG,
} from "@/components/education/educationTheme";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ErrorNotice, LoadingState } from "@/components/ui/kit";
import { errorMessage } from "@/lib/format";
import {
  villageAssessmentsApi,
  type VillageAssessmentRecord,
} from "@/lib/services/villageAssessments";
import { useAuth } from "@/lib/useAuth";
import { formatDisplayDate } from "@/lib/villageAssessments/presentation";
import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { VillageAssessmentForm } from "./VillageAssessmentForm";
import { VillageAssessmentSummary } from "./VillageAssessmentSummary";

type ToastTone = "success" | "error" | "info";
type ManagerView = "list" | "form" | "summary";

/**
 * Mobile port of aman_foundation/src/components/village-assessments/
 * VillageAssessmentManager.jsx. The list, four-step form and summary preview
 * live in this screen exactly like the web manager's internal view state.
 */
export default function VillageAssessmentManagerScreen() {
  const router = useRouter();
  const { user, isLoading: authLoading, can } = useAuth();
  const permissionsReady =
    Boolean(user?.permissions) || (!authLoading && Boolean(user));
  const canWrite = permissionsReady && can("participants", "WRITE");

  const [assessments, setAssessments] = useState<VillageAssessmentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");

  const [view, setView] = useState<ManagerView>("list");
  const [editing, setEditing] = useState<VillageAssessmentRecord | null>(null);
  const [draft, setDraft] = useState<Record<string, any> | null>(null);
  const [summaryCanSave, setSummaryCanSave] = useState(false);
  const [formMode, setFormMode] = useState<"create" | "edit">("create");
  const [formKey, setFormKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] =
    useState<VillageAssessmentRecord | null>(null);

  const [toast, setToast] = useState<{
    message: string;
    tone: ToastTone;
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadRequestRef = useRef(0);

  const notify = useCallback(
    (message: string, tone: ToastTone = "info") => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToast({ message, tone });
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, 3500);
    },
    [],
  );

  React.useEffect(
    () => () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    },
    [],
  );

  const loadAssessments = useCallback(
    async (silent = false) => {
      if (!permissionsReady) return;
      const requestId = loadRequestRef.current + 1;
      loadRequestRef.current = requestId;
      if (!silent) setLoading(true);

      try {
        const response = await villageAssessmentsApi.list();
        if (loadRequestRef.current !== requestId) return;
        if (response?.success === false) {
          throw new Error(
            response.error || "Could not load village assessments.",
          );
        }
        setAssessments(Array.isArray(response.data) ? response.data : []);
        setLoadError("");
      } catch (err) {
        if (loadRequestRef.current !== requestId) return;
        setLoadError(errorMessage(err, "Could not load village assessments."));
      } finally {
        if (loadRequestRef.current === requestId) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [permissionsReady],
  );

  useFocusEffect(
    useCallback(() => {
      if (!permissionsReady) return;
      void loadAssessments();
    }, [permissionsReady, loadAssessments]),
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return assessments;
    return assessments.filter((item) =>
      [
        item.villageName,
        item.locationDetails,
        item.surveyorName,
        item.villageHeadName,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query)),
    );
  }, [assessments, search]);

  const goToList = useCallback(() => {
    setView("list");
    setEditing(null);
    setDraft(null);
    setSummaryCanSave(false);
  }, []);

  const openNew = () => {
    setEditing(null);
    setDraft(null);
    setSummaryCanSave(false);
    setFormMode("create");
    setFormKey((key) => key + 1);
    setView("form");
  };

  const openEdit = (assessment: VillageAssessmentRecord) => {
    setEditing(assessment);
    setDraft(null);
    setSummaryCanSave(false);
    setFormMode("edit");
    setFormKey((key) => key + 1);
    setView("form");
  };

  const openView = (assessment: VillageAssessmentRecord) => {
    setEditing(assessment);
    setDraft(assessment);
    setSummaryCanSave(false);
    setView("summary");
  };

  const previewDraft = (values: Record<string, any>) => {
    setDraft(values);
    setSummaryCanSave(true);
    setView("summary");
  };

  const editFromSummary = () => {
    if (!summaryCanSave) {
      if (editing) openEdit(editing);
      else openNew();
      return;
    }
    setFormMode(editing?.id ? "edit" : "create");
    setFormKey((key) => key + 1);
    setView("form");
  };

  const saveAssessment = async () => {
    if (!draft || saving) return;
    const isUpdate = Boolean(editing?.id);
    setSaving(true);
    try {
      const response = isUpdate
        ? await villageAssessmentsApi.update(String(editing?.id), draft)
        : await villageAssessmentsApi.create(draft);
      if (response?.success === false) {
        throw new Error(
          response.error || "Failed to save village assessment.",
        );
      }
      const savedName = response.data?.villageName || draft.villageName;
      notify(
        isUpdate
          ? `Village assessment for ${savedName} updated.`
          : `Village assessment for ${savedName} saved. The village is now available to participants.`,
        "success",
      );
      await loadAssessments(true);
      goToList();
    } catch (err) {
      notify(errorMessage(err, "Failed to save village assessment."), "error");
    } finally {
      setSaving(false);
    }
  };

  const deleteAssessment = async (assessment: VillageAssessmentRecord) => {
    try {
      const response = await villageAssessmentsApi.remove(assessment.id);
      if (response?.success === false) {
        throw new Error(
          response.error || "Failed to delete village assessment.",
        );
      }
      notify(
        `Village assessment for ${assessment.villageName} deleted.`,
        "success",
      );
      await loadAssessments(true);
    } catch (err) {
      notify(errorMessage(err, "Failed to delete village assessment."), "error");
    } finally {
      setDeleteTarget(null);
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    void loadAssessments(true);
  };

  const header = (showAdd: boolean) => (
    <>
      <TouchableOpacity
        style={styles.backLink}
        activeOpacity={0.7}
        onPress={() => router.push("/beneficiary_master_profile" as never)}
      >
        <MaterialIcons name="arrow-back" size={16} color={EDU.slate500} />
        <Text style={styles.backLinkText}>Back to Participants</Text>
      </TouchableOpacity>

      <View style={styles.pageHeader}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.eyebrow}>Participants • Village Directory</Text>
          <Text style={styles.pageTitle}>Village Assessments</Text>
          <Text style={styles.pageDescription}>
            Villages saved here become the selectable options when creating or
            editing participants.
          </Text>
        </View>
        {showAdd && canWrite ? (
          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.addButton}
            onPress={openNew}
          >
            <MaterialIcons
              name="add-location-alt"
              size={17}
              color="#ffffff"
            />
            <Text style={styles.addButtonText}>Add Village Assessment</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </>
  );

  const toastOverlay = toast ? (
    <View pointerEvents="none" style={styles.toastWrap}>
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
  ) : null;

  return (
    <View style={styles.root}>
      {view === "form" ? (
        <VillageAssessmentForm
          key={formKey}
          header={header(false)}
          initialValues={draft || editing}
          mode={formMode}
          onCancel={goToList}
          onPreview={previewDraft}
          onNotify={notify}
        />
      ) : null}

      {view === "summary" && draft ? (
        <VillageAssessmentSummary
          header={header(false)}
          data={draft}
          canSave={summaryCanSave && canWrite}
          canEdit={canWrite}
          saving={saving}
          onSave={() => void saveAssessment()}
          onEdit={editFromSummary}
          onBack={goToList}
          onNotify={notify}
        />
      ) : null}

      {view === "list" ? (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={[EDU.primary]}
              tintColor={EDU.primary}
            />
          }
        >
          {header(true)}

          <View style={styles.searchBlock}>
            <View style={styles.searchRow}>
              <MaterialIcons
                name="search"
                size={18}
                color={EDU.onSurfaceVariant}
                style={styles.searchIcon}
              />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search villages, location or surveyor..."
                placeholderTextColor="rgba(61,73,69,0.7)"
                style={styles.searchInput}
                autoCapitalize="none"
                autoCorrect={false}
              />
              {search ? (
                <TouchableOpacity
                  onPress={() => setSearch("")}
                  style={styles.searchClear}
                  hitSlop={8}
                  accessibilityLabel="Clear search"
                >
                  <MaterialIcons
                    name="close"
                    size={16}
                    color={EDU.onSurfaceVariant}
                  />
                </TouchableOpacity>
              ) : null}
            </View>
            <Text style={styles.countText}>
              {filtered.length} of {assessments.length} village
              {assessments.length === 1 ? "" : "s"}
            </Text>
          </View>

          {loading ? (
            <View style={styles.stateCard}>
              <LoadingState label="Loading village assessments..." />
            </View>
          ) : loadError ? (
            <View style={styles.stateCard}>
              <ErrorNotice
                message={loadError}
                onRetry={() => void loadAssessments()}
              />
            </View>
          ) : assessments.length === 0 ? (
            <View style={styles.emptyCard}>
              <MaterialIcons
                name="location-city"
                size={38}
                color={EDU.onSurfaceVariant}
              />
              <Text style={styles.emptyTitle}>No village assessments yet</Text>
              <Text style={styles.emptyText}>
                Add the first village assessment to start building the village
                dropdown for participants.
              </Text>
              {canWrite ? (
                <TouchableOpacity
                  activeOpacity={0.8}
                  style={styles.emptyAddButton}
                  onPress={openNew}
                >
                  <MaterialIcons
                    name="add-location-alt"
                    size={17}
                    color="#ffffff"
                  />
                  <Text style={styles.addButtonText}>
                    Add Village Assessment
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : filtered.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                No village assessments match your search.
              </Text>
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              {filtered.map((assessment) => (
                <AssessmentCard
                  key={assessment.id}
                  assessment={assessment}
                  canWrite={canWrite}
                  onView={() => openView(assessment)}
                  onEdit={() => openEdit(assessment)}
                  onDelete={() => setDeleteTarget(assessment)}
                />
              ))}
            </View>
          )}
        </ScrollView>
      ) : null}

      <ConfirmDialog
        visible={Boolean(deleteTarget)}
        title="Delete Village Assessment"
        message={
          deleteTarget
            ? `Delete the assessment for "${deleteTarget.villageName}"? Existing participants keep their saved village, but it will no longer appear in the dropdown for new selections.`
            : ""
        }
        confirmText="Delete"
        variant="danger"
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void deleteAssessment(deleteTarget);
        }}
      />

      {toastOverlay}
    </View>
  );
}

function AssessmentCard({
  assessment,
  canWrite,
  onView,
  onEdit,
  onDelete,
}: {
  assessment: VillageAssessmentRecord;
  canWrite: boolean;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {assessment.villageName}
          </Text>
          <Text style={styles.cardSubtitle} numberOfLines={2}>
            {assessment.locationDetails || "—"}
          </Text>
        </View>
        <MaterialIcons name="location-on" size={20} color={EDU.primary} />
      </View>

      <View style={styles.cardGrid}>
        <View style={styles.cardCell}>
          <Text style={styles.cardLabel}>Visit date</Text>
          <Text style={styles.cardValue}>
            {formatDisplayDate(assessment.visitDate)}
          </Text>
        </View>
        <View style={styles.cardCell}>
          <Text style={styles.cardLabel}>Surveyor</Text>
          <Text style={styles.cardValue} numberOfLines={1}>
            {assessment.surveyorName || "—"}
          </Text>
        </View>
        <View style={styles.cardCell}>
          <Text style={styles.cardLabel}>Village head</Text>
          <Text style={styles.cardValue} numberOfLines={1}>
            {assessment.villageHeadName || "—"}
          </Text>
        </View>
        <View style={styles.cardCell}>
          <Text style={styles.cardLabel}>Population</Text>
          <Text style={styles.cardValue}>
            {assessment.population || "—"} / {assessment.households || "—"} HH
          </Text>
        </View>
      </View>

      <View style={styles.cardActions}>
        <TouchableOpacity
          activeOpacity={0.75}
          style={[styles.cardActionButton, styles.viewAction]}
          onPress={onView}
        >
          <MaterialIcons name="visibility" size={15} color={EDU.primary} />
          <Text style={[styles.cardActionText, { color: EDU.primary }]}>
            View
          </Text>
        </TouchableOpacity>

        {canWrite ? (
          <>
            <TouchableOpacity
              activeOpacity={0.75}
              style={styles.cardActionButton}
              onPress={onEdit}
            >
              <MaterialIcons name="edit" size={15} color={EDU.onSurface} />
              <Text style={styles.cardActionText}>Edit</Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.75}
              style={[styles.cardActionButton, styles.deleteAction]}
              onPress={onDelete}
              accessibilityLabel={`Delete assessment for ${assessment.villageName}`}
            >
              <MaterialIcons name="delete" size={15} color={EDU.error} />
              <Text style={[styles.cardActionText, { color: EDU.error }]}>
                Delete
              </Text>
            </TouchableOpacity>
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: EDU.surface },
  scroll: { flex: 1, backgroundColor: EDU.surface },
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
    marginBottom: 14,
  },
  backLinkText: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: "700",
    letterSpacing: 1.05,
    textTransform: "uppercase",
    color: EDU.slate500,
  },
  pageHeader: {
    marginBottom: 18,
    gap: 12,
  },
  eyebrow: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 0.55,
    textTransform: "uppercase",
    color: EDU.primary,
    marginBottom: 4,
  },
  pageTitle: {
    fontSize: 24,
    lineHeight: 29,
    fontWeight: "700",
    letterSpacing: -0.24,
    color: EDU.onSurface,
  },
  pageDescription: {
    marginTop: 5,
    fontSize: 14,
    lineHeight: 20,
    color: EDU.onSurfaceVariant,
    maxWidth: 672,
  },
  addButton: {
    minHeight: 40,
    borderRadius: 999,
    backgroundColor: EDU.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 15,
    paddingVertical: 9,
    shadowColor: EDU.primary,
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  addButtonText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
    color: "#ffffff",
  },
  searchBlock: { marginBottom: 14 },
  searchRow: {
    position: "relative",
    justifyContent: "center",
  },
  searchIcon: { position: "absolute", left: 12, zIndex: 1 },
  searchInput: {
    minHeight: 38,
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainer,
    paddingLeft: 36,
    paddingRight: 38,
    paddingVertical: 8,
    fontSize: 14,
    lineHeight: 20,
    color: EDU.onSurface,
  },
  searchClear: {
    position: "absolute",
    right: 10,
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  countText: {
    marginTop: 8,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    color: EDU.onSurfaceVariant,
  },
  stateCard: {
    borderRadius: 16,
    backgroundColor: EDU.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.16)",
    padding: 12,
    ...EDU_SHADOW,
  },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "rgba(188,202,196,0.55)",
    backgroundColor: EDU.surfaceContainerLowest,
    paddingHorizontal: 20,
    paddingVertical: 32,
    alignItems: "center",
  },
  emptyTitle: {
    marginTop: 8,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "700",
    color: EDU.onSurface,
    textAlign: "center",
  },
  emptyText: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 19,
    color: EDU.onSurfaceVariant,
    textAlign: "center",
    maxWidth: 420,
  },
  emptyAddButton: {
    marginTop: 14,
    minHeight: 38,
    borderRadius: 999,
    backgroundColor: EDU.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 15,
    paddingVertical: 9,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    backgroundColor: EDU.surfaceContainerLowest,
    padding: 14,
    ...EDU_SHADOW,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  cardTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "700",
    color: EDU.onSurface,
  },
  cardSubtitle: {
    marginTop: 2,
    fontSize: 12,
    lineHeight: 16,
    color: EDU.onSurfaceVariant,
  },
  cardGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 10,
    marginTop: 12,
  },
  cardCell: { width: "48%" },
  cardLabel: {
    fontSize: 9.5,
    lineHeight: 13,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
    marginBottom: 2,
  },
  cardValue: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: "600",
    color: EDU.onSurface,
  },
  cardActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(188,202,196,0.2)",
  },
  cardActionButton: {
    minHeight: 32,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: EDU.surfaceContainerLowest,
  },
  viewAction: { borderColor: "rgba(0,104,87,0.3)" },
  deleteAction: {
    marginLeft: "auto",
    borderColor: "transparent",
    backgroundColor: "transparent",
  },
  cardActionText: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    color: EDU.onSurface,
  },
  toastWrap: {
    position: "absolute",
    left: 16,
    right: 16,
    top: 12,
    alignItems: "center",
    zIndex: 50,
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    maxWidth: 520,
    borderRadius: 12,
    backgroundColor: EDU.onSurface,
    paddingHorizontal: 16,
    paddingVertical: 12,
    ...EDU_SHADOW_LG,
    elevation: 14,
  },
  toastText: {
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
    color: "#ffffff",
  },
});
