import { WebModal } from "@/components/ui/WebModal";
import { useToast } from "@/context/ToastContext";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import { MaterialIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

type CategoryKey = "schools" | "centres" | "programs";

interface Entity {
  id: string;
  name: string;
  category?: string | null;
}

const CATEGORIES: {
  key: CategoryKey;
  label: string;
  icon: string;
  empty: string;
  link: (id: string) => string;
}[] = [
  {
    key: "schools",
    label: "Schools",
    icon: "school",
    empty: "No schools assigned.",
    link: (id) => `/school/${id}`,
  },
  {
    key: "centres",
    label: "After School Centres",
    icon: "cottage",
    empty: "No after school centres assigned.",
    link: (id) => `/centre/${id}`,
  },
  {
    key: "programs",
    label: "Livelihood Programs",
    icon: "agriculture",
    empty: "No livelihood programs assigned.",
    link: (id) => `/program/${id}`,
  },
];

function normalizeList(list: any[] | null | undefined): Entity[] {
  return (list || [])
    .filter(Boolean)
    .map((item) => ({
      id: item.id,
      name: item.name || "Unnamed",
      category: item.category || null,
    }));
}

function signatureOf(schools: Entity[], centres: Entity[], programs: Entity[]): string {
  return [
    schools.map((item) => `${item.id}:${item.name}`).join(","),
    centres.map((item) => `${item.id}:${item.name}`).join(","),
    programs.map((item) => `${item.id}:${item.name}`).join(","),
  ].join("|");
}

/**
 * Fellow Assignments tab, ported from the web app's `AssignmentsSection.jsx`
 * (cards for assigned schools/centres/programs + Edit Assignments modal).
 */
export function FellowAssignmentsSection({
  title = "Assignments",
  isFellow = false,
  fellowId = null,
  userId = null,
  schools = [],
  centres = [],
  programs = [],
  canEdit = false,
  canEditLivelihoodPrograms = canEdit,
  onChanged,
}: {
  title?: string;
  isFellow?: boolean;
  fellowId?: string | null;
  userId?: string | null;
  schools?: any[];
  centres?: any[];
  programs?: any[];
  canEdit?: boolean;
  canEditLivelihoodPrograms?: boolean;
  onChanged?: () => void;
}) {
  const router = useRouter();
  const toast = useToast();

  const normalizedSchools = useMemo(() => normalizeList(schools), [schools]);
  const normalizedCentres = useMemo(() => normalizeList(centres), [centres]);
  const normalizedPrograms = useMemo(() => normalizeList(programs), [programs]);
  const signature = signatureOf(normalizedSchools, normalizedCentres, normalizedPrograms);

  const [assigned, setAssigned] = useState<{ schools: Entity[]; centres: Entity[]; programs: Entity[] }>({
    schools: normalizedSchools,
    centres: normalizedCentres,
    programs: normalizedPrograms,
  });
  const syncedSignature = useRef(signature);

  useEffect(() => {
    if (syncedSignature.current === signature) return;
    syncedSignature.current = signature;
    setAssigned({
      schools: normalizedSchools,
      centres: normalizedCentres,
      programs: normalizedPrograms,
    });
  }, [signature, normalizedSchools, normalizedCentres, normalizedPrograms]);

  const [open, setOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<CategoryKey>("schools");
  const [search, setSearch] = useState("");
  const [options, setOptions] = useState<{
    schools: Entity[];
    centres: Entity[];
    programs: Entity[];
  }>({ schools: [], centres: [], programs: [] });
  const [optionsLoaded, setOptionsLoaded] = useState(false);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [busyKey, setBusyKey] = useState("");

  const targetId = isFellow ? fellowId : userId;
  const canOpenEditor = Boolean(canEdit && targetId);

  useEffect(() => {
    if (!open || optionsLoaded) return;

    let cancelled = false;
    const loadOptions = async () => {
      setLoadingOptions(true);
      try {
        const [schoolsRes, centresRes, programsRes] = await Promise.all([
          api.get<{ success: boolean; data: any[] }>("/api/schools"),
          api.get<{ success: boolean; data: any[] }>("/api/after-school-centres"),
          api.get<{ success: boolean; data: any }>("/api/livelihood/programs"),
        ]);
        if (cancelled) return;

        const programData = (programsRes as any)?.data?.programs || programsRes?.data || [];
        setOptions({
          schools: normalizeList(schoolsRes?.success ? schoolsRes.data : []),
          centres: normalizeList(centresRes?.success ? centresRes.data : []),
          programs: normalizeList(Array.isArray(programData) ? programData : []),
        });
        setOptionsLoaded(true);
      } catch (err) {
        console.error("Failed to load assignment options:", err);
        if (!cancelled) toast.error("Could not load assignment options");
      } finally {
        if (!cancelled) setLoadingOptions(false);
      }
    };

    void loadOptions();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, optionsLoaded]);

  const handleOpen = () => {
    setOpen(true);
    setSearch("");
    setActiveCategory("schools");
  };

  const endpointFor = (category: CategoryKey, entityId: string) => {
    const base = {
      schools: `/api/schools/${entityId}`,
      centres: `/api/after-school-centres/${entityId}`,
      programs: `/api/livelihood/programs/${entityId}`,
    }[category];

    return isFellow ? `${base}/fellows` : `${base}/program-managers`;
  };

  const handleToggle = async (category: CategoryKey, entity: Entity) => {
    if (!canOpenEditor || !targetId) return;
    if (category === "programs" && !canEditLivelihoodPrograms) {
      toast.error("Only an admin can change livelihood program assignments");
      return;
    }
    const key = `${category}:${entity.id}`;
    if (busyKey === key) return;

    const isAssigned = assigned[category].some((item) => item.id === entity.id);
    setBusyKey(key);

    try {
      const endpoint = endpointFor(category, entity.id);
      const body = isFellow ? { fellowId: targetId } : { userId: targetId };
      const response = isAssigned
        ? await api.remove<{ success?: boolean }>(endpoint, body)
        : await api.post<{ success?: boolean }>(endpoint, body);

      if (response && (response as any).success === false) {
        toast.error((response as any).error || `Failed to ${isAssigned ? "remove" : "assign"}`);
        return;
      }

      setAssigned((prev) => ({
        ...prev,
        [category]: isAssigned
          ? prev[category].filter((item) => item.id !== entity.id)
          : [...prev[category], { id: entity.id, name: entity.name, category: entity.category || null }],
      }));
      toast.success(isAssigned ? "Assignment removed" : "Assignment added");
      onChanged?.();
    } catch (err) {
      console.error("Failed to update assignment:", err);
      toast.error(errorMessage(err, "An error occurred while updating the assignment"));
    } finally {
      setBusyKey("");
    }
  };

  const activeConfig = CATEGORIES.find((item) => item.key === activeCategory) || CATEGORIES[0];
  const visibleCategories = CATEGORIES.filter((category) => assigned[category.key].length > 0);
  const assignedIds = new Set(assigned[activeCategory].map((item) => item.id));
  const mergedOptions = [
    ...options[activeCategory],
    ...assigned[activeCategory].filter(
      (item) => !options[activeCategory].some((option) => option.id === item.id),
    ),
  ].filter((item) => item.name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <View>
      <View style={styles.headerRow}>
        <View style={styles.headerTitleWrap}>
          <MaterialIcons name="assignment-ind" size={22} color="#006857" />
          <Text style={styles.headerTitle}>{title}</Text>
        </View>
        {canOpenEditor ? (
          <TouchableOpacity activeOpacity={0.8} style={styles.editButton} onPress={handleOpen}>
            <MaterialIcons name="edit" size={16} color="#ffffff" />
            <Text style={styles.editButtonText}>Edit Assignments</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {visibleCategories.length === 0 ? (
        <View style={styles.emptyCard}>
          <MaterialIcons name="assignment-ind" size={36} color="#cbd5e1" />
          <Text style={styles.emptyTitle}>No assignments yet</Text>
          <Text style={styles.emptyText}>
            No schools, after school centres, or livelihood programs are assigned.
          </Text>
        </View>
      ) : (
        <View style={{ gap: 16 }}>
          {visibleCategories.map((category) => {
            const items = assigned[category.key];
            return (
              <View key={category.key} style={styles.categoryCard}>
                <View style={styles.categoryHeader}>
                  <View style={styles.categoryTitleWrap}>
                    <MaterialIcons
                      name={category.icon as never}
                      size={20}
                      color="#006857"
                    />
                    <Text style={styles.categoryTitle} numberOfLines={1}>
                      {category.label}
                    </Text>
                  </View>
                  <View style={styles.countPill}>
                    <Text style={styles.countPillText}>{items.length}</Text>
                  </View>
                </View>
                {items.length === 0 ? (
                  <Text style={styles.categoryEmpty}>{category.empty}</Text>
                ) : (
                  <View style={{ gap: 8 }}>
                    {items.map((item) => (
                      <TouchableOpacity
                        key={item.id}
                        activeOpacity={0.7}
                        style={styles.itemRow}
                        onPress={() => router.push(category.link(item.id) as never)}
                      >
                        <Text style={styles.itemName} numberOfLines={1}>
                          {item.name}
                          {category.key === "programs" && item.category ? (
                            <Text style={styles.programCategory}>
                              {" "}
                              {item.category === "FARM" ? "Farm" : "Non-Farm"}
                            </Text>
                          ) : null}
                        </Text>
                        <MaterialIcons name="chevron-right" size={16} color="#94a3b8" />
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}

      <WebModal
        visible={open}
        title="Edit Assignments"
        subtitle="Assign or remove schools, centres, and livelihood programs."
        onClose={() => setOpen(false)}
        maxHeightRatio={0.9}
        top={
          <View style={styles.tabStripWrap}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.tabStripContent}
            >
              {CATEGORIES.map((category) => {
                const isActive = activeCategory === category.key;
                return (
                  <TouchableOpacity
                    key={category.key}
                    activeOpacity={0.75}
                    onPress={() => {
                      setActiveCategory(category.key);
                      setSearch("");
                    }}
                    style={[styles.tabItem, isActive && styles.tabItemActive]}
                  >
                    <Text style={[styles.tabText, isActive && styles.tabTextActive]}>
                      {category.label} ({assigned[category.key].length})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        }
        footer={
          <TouchableOpacity
            activeOpacity={0.75}
            style={styles.doneButton}
            onPress={() => setOpen(false)}
          >
            <Text style={styles.doneButtonText}>Done</Text>
          </TouchableOpacity>
        }
      >
        <View style={{ gap: 16 }}>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={`Search ${activeConfig.label.toLowerCase()}...`}
            placeholderTextColor="rgba(61,73,69,0.7)"
            style={styles.searchInput}
          />

          {activeCategory === "programs" && !canEditLivelihoodPrograms ? (
            <View style={styles.adminNotice}>
              <Text style={styles.adminNoticeText}>
                Only an admin can change livelihood program assignments.
              </Text>
            </View>
          ) : null}

          {loadingOptions ? (
            <Text style={styles.modalStateText}>Loading options...</Text>
          ) : mergedOptions.length === 0 ? (
            <Text style={styles.modalStateText}>
              No {activeConfig.label.toLowerCase()} found.
            </Text>
          ) : (
            <View style={{ gap: 8 }}>
              {mergedOptions.map((entity) => {
                const isAssigned = assignedIds.has(entity.id);
                const isBusy = busyKey === `${activeCategory}:${entity.id}`;
                const categoryLocked =
                  activeCategory === "programs" && !canEditLivelihoodPrograms;
                return (
                  <View
                    key={entity.id}
                    style={[styles.optionRow, isAssigned && styles.optionRowAssigned]}
                  >
                    <View style={{ minWidth: 0, flex: 1 }}>
                      <Text style={styles.optionName} numberOfLines={1}>
                        {entity.name}
                      </Text>
                      {activeCategory === "programs" && entity.category ? (
                        <Text style={styles.optionProgramCategory}>
                          {entity.category === "FARM" ? "Farm" : "Non-Farm"}
                        </Text>
                      ) : null}
                    </View>
                    <TouchableOpacity
                      activeOpacity={0.75}
                      disabled={isBusy || categoryLocked}
                      onPress={() => void handleToggle(activeCategory, entity)}
                      style={[
                        styles.actionButton,
                        isAssigned ? styles.actionButtonRemove : styles.actionButtonAdd,
                        (isBusy || categoryLocked) && { opacity: 0.6 },
                      ]}
                    >
                      <Text
                        style={[
                          styles.actionButtonText,
                          { color: isAssigned ? "#93000a" : "#006857" },
                        ]}
                      >
                        {categoryLocked
                          ? "Admin only"
                          : isBusy
                            ? "Saving..."
                            : isAssigned
                              ? "Remove"
                              : "Assign"}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </WebModal>
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 16,
  },
  headerTitleWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerTitle: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: "700",
    color: "#191c1d",
  },
  editButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#006857",
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    shadowColor: "#006857",
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  editButtonText: { color: "#ffffff", fontSize: 12, fontWeight: "600" },
  emptyCard: {
    backgroundColor: "#ffffff",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.12)",
    padding: 24,
    alignItems: "center",
    shadowColor: "#191c1d",
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  emptyTitle: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: "600",
    color: "#191c1d",
  },
  emptyText: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 17,
    color: "#3d4945",
    textAlign: "center",
  },
  categoryCard: {
    backgroundColor: "#ffffff",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.12)",
    padding: 20,
    shadowColor: "#191c1d",
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  categoryHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 16,
  },
  categoryTitleWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  categoryTitle: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "700",
    color: "#191c1d",
    flexShrink: 1,
  },
  countPill: {
    backgroundColor: "rgba(0,104,87,0.1)",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  countPillText: { fontSize: 12, fontWeight: "700", color: "#006857" },
  categoryEmpty: {
    fontSize: 14,
    lineHeight: 19,
    fontStyle: "italic",
    color: "#3d4945",
  },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 2,
  },
  itemName: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: "#191c1d",
  },
  programCategory: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "400",
    letterSpacing: 0.5,
    color: "#94a3b8",
  },
  tabStripWrap: {
    borderBottomWidth: 1,
    borderBottomColor: "#edeeef",
    backgroundColor: "#ffffff",
  },
  tabStripContent: { paddingHorizontal: 8 },
  tabItem: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
    marginBottom: -1,
  },
  tabItemActive: { borderBottomColor: "#006857" },
  tabText: {
    fontSize: 12,
    lineHeight: 16,
    color: "#3d4945",
    fontWeight: "400",
  },
  tabTextActive: { color: "#006857", fontWeight: "600" },
  searchInput: {
    minHeight: 40,
    borderWidth: 1,
    borderColor: "#bccac4",
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
    fontSize: 14,
    color: "#191c1d",
    backgroundColor: "#ffffff",
  },
  adminNotice: {
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "#fde68a",
    borderRadius: 16,
    padding: 12,
  },
  adminNoticeText: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "500",
    color: "#b45309",
  },
  modalStateText: {
    paddingVertical: 40,
    textAlign: "center",
    fontSize: 14,
    color: "#3d4945",
  },
  optionRow: {
    flexDirection: "column",
    alignItems: "stretch",
    gap: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#bccac4",
    backgroundColor: "#ffffff",
  },
  optionRowAssigned: {
    borderColor: "rgba(0,104,87,0.3)",
    backgroundColor: "rgba(0,104,87,0.05)",
  },
  optionName: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
    color: "#191c1d",
  },
  optionProgramCategory: {
    marginTop: 2,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: "#94a3b8",
  },
  actionButton: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  actionButtonAdd: { backgroundColor: "rgba(0,104,87,0.1)" },
  actionButtonRemove: { backgroundColor: "#ffdad6" },
  actionButtonText: { fontSize: 12, lineHeight: 16, fontWeight: "600" },
  doneButton: {
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#bccac4",
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  doneButtonText: { fontSize: 14, fontWeight: "600", color: "#191c1d" },
});
