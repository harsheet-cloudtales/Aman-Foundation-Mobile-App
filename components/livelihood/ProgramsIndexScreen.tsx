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
import { WebSelectField } from "@/components/ui/FormFields";
import { Pagination } from "@/components/ui/Pagination";
import { EmptyState, ErrorNotice, LoadingState, UI } from "@/components/ui/kit";
import { useLivelihoodTypes } from "@/hooks/useLivelihoodTypes";
import { errorMessage } from "@/lib/format";
import {
  CATEGORY_META,
  getLivelihoodAccess,
  programComponents,
  resolveTypeConfig,
  typeLabel,
} from "@/lib/livelihood";
import {
  livelihoodApi,
  type LivelihoodCategory,
  type LivelihoodProgram,
} from "@/lib/services/livelihood";
import { useAuth } from "@/lib/useAuth";
import { ManageTypesModal } from "./ManageTypesModal";
import { ProgramFormModal } from "./ProgramFormModal";
import { FieldLabel, PillButton, Tag, ToastBanner, useTransientToast } from "./ui";

const PAGE_SIZE = 9;

export function ProgramsIndexScreen({
  category,
  title,
  description,
  addLabel = "Add Program",
}: {
  category: LivelihoodCategory;
  title: string;
  description: string;
  addLabel?: string;
}) {
  const router = useRouter();
  const { user, can } = useAuth();
  const { types } = useLivelihoodTypes();
  const { toast, notify, clear } = useTransientToast();
  const access = getLivelihoodAccess(user, can);
  const tone = CATEGORY_META[category] || CATEGORY_META.FARM;
  const canEditPrograms = access.isAdmin || access.canWriteLivelihood;

  const [programs, setPrograms] = useState<LivelihoodProgram[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("__all__");
  const [page, setPage] = useState(1);
  const [showAdd, setShowAdd] = useState(false);
  const [showTypes, setShowTypes] = useState(false);
  const [editProgram, setEditProgram] = useState<LivelihoodProgram | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        setPrograms(await livelihoodApi.listPrograms(category));
      } catch (err) {
        setError(errorMessage(err, "Could not load programs."));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [category],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const typeOptions = useMemo(() => {
    const seen = new Map<string, string>();
    // Every active type configured for this category must be filterable even
    // when no program currently uses it (e.g. a newly added type).
    types.forEach((type) => {
      if (!type.active) return;
      if (category !== "MIXED" && type.category !== category) return;
      seen.set(type.key, type.label || type.key);
    });
    // Keep types that are still referenced by existing programs, including
    // inactive ones, so those programs remain filterable.
    programs.forEach((program) => {
      (program.components || []).forEach((component) => {
        if (!component.typeKey || seen.has(component.typeKey)) return;
        const config = resolveTypeConfig(component.typeKey, types);
        if (category !== "MIXED" && config?.category && config.category !== category) return;
        seen.set(component.typeKey, config?.label || component.typeKey);
      });
    });
    return [
      { value: "__all__", label: "All activity types" },
      ...[...seen.entries()]
        .sort((a, b) => a[1].localeCompare(b[1]))
        .map(([value, label]) => ({ value, label })),
    ];
  }, [programs, types, category]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return programs.filter((program) => {
      if (typeFilter !== "__all__") {
        const hasType = (program.components || []).some((component) => component.typeKey === typeFilter);
        if (!hasType) return false;
      }
      if (!query) return true;
      return (
        (program.name || "").toLowerCase().includes(query) ||
        (program.description || "").toLowerCase().includes(query)
      );
    });
  }, [programs, search, typeFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedPrograms = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const totals = useMemo(() => {
    let participants = 0;
    let target = 0;
    let components = 0;
    programs.forEach((program) => {
      participants += program._count?.assignments || 0;
      components += program.components?.length || 0;
      (program.components || []).forEach((component) => {
        target += Number(component.target) || 0;
      });
    });
    return { participants, target, components };
  }, [programs]);

  const afterChange = useCallback(() => {
    void load(true);
  }, [load]);

  const renderCard = (program: LivelihoodProgram) => {
    const comps = programComponents(program);
    const single = comps.length === 1 ? comps[0] : null;
    const singleConfig = single ? resolveTypeConfig(single.typeKey, types) : null;
    const topLabel =
      comps.length > 1
        ? program.category === "MIXED"
          ? "Integrated"
          : "Combined"
        : singleConfig?.label || program.type || "Program";
    const shown = comps.slice(0, 3);
    const extra = comps.length - shown.length;
    return (
      <TouchableOpacity
        key={program.id}
        activeOpacity={0.78}
        style={styles.programCard}
        onPress={() => router.push(`/program/${program.id}` as never)}
      >
        {canEditPrograms ? (
          <TouchableOpacity
            onPress={() => setEditProgram(program)}
            style={styles.cardEditButton}
            hitSlop={8}
            accessibilityLabel="Edit program"
          >
            <MaterialIcons name="edit" size={18} color="#64748b" />
          </TouchableOpacity>
        ) : null}
        <Tag label={topLabel} bg={tone.badgeBg} color={tone.badgeFg} />
        <Text style={styles.cardTitle} numberOfLines={1}>
          {program.name}
        </Text>
        <Text style={styles.cardDescription} numberOfLines={2}>
          {program.description || "—"}
        </Text>
        {shown.length > 0 ? (
          <View style={styles.chipsRow}>
            {shown.map((component) => (
              <Tag
                key={component.typeKey}
                label={typeLabel(component.typeKey, types)}
                bg="#eef2f7"
                color="#475569"
                tiny
              />
            ))}
            {extra > 0 ? <Tag label={`+${extra}`} bg="#eef2f7" color="#475569" tiny /> : null}
          </View>
        ) : null}
        <View style={styles.cardStats}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.statLabel}>{comps.length > 1 ? "Activities" : "Target"}</Text>
            <Text style={styles.statValue} numberOfLines={1}>
              {comps.length > 1
                ? `${comps.length} types`
                : single?.target
                  ? `${single.target} ${singleConfig?.programTargetUnit || "units"}`
                  : "—"}
            </Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.statLabel}>Participants</Text>
            <Text style={[styles.statValue, { color: UI.primary }]} numberOfLines={1}>
              {program._count?.assignments || 0} Families
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={{ flex: 1 }}>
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
        <TouchableOpacity
          style={styles.backLink}
          onPress={() => router.push("/livelihood_management_hub" as never)}
          activeOpacity={0.7}
        >
          <MaterialIcons name="arrow-back" size={15} color="#64748b" />
          <Text style={styles.backText}>BACK TO LIVELIHOOD HUB</Text>
        </TouchableOpacity>

        <View style={styles.headingRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.description}>{description}</Text>
          </View>
        </View>

        <View style={styles.actionRow}>
          {category !== "MIXED" ? (
            <PillButton
              label="Manage Types"
              icon="category"
              variant="soft"
              small
              onPress={() => setShowTypes(true)}
            />
          ) : null}
          <PillButton label={addLabel} icon="add-box" small onPress={() => setShowAdd(true)} />
        </View>

        <ToastBanner toast={toast} onClose={clear} />
        {error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}

        <View style={styles.kpiRow}>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Active Programs</Text>
            <Text style={[styles.kpiValue, { color: tone.statColor }]}>{programs.length}</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Total Participants</Text>
            <Text style={styles.kpiValue}>{totals.participants}</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>{category === "MIXED" ? "Activities" : "Total Target"}</Text>
            <Text style={styles.kpiValue}>
              {(category === "MIXED" ? totals.components : totals.target).toLocaleString("en-IN")}
            </Text>
          </View>
        </View>

        <View style={styles.listPanel}>
          <Text style={styles.panelTitle}>{title} Overview</Text>

          <View style={styles.searchRow}>
            <MaterialIcons name="search" size={19} color={UI.muted} />
            <TextInput
              value={search}
              onChangeText={(value) => {
                setSearch(value);
                setPage(1);
              }}
              placeholder="Search programs..."
              placeholderTextColor="#94a3b8"
              style={styles.searchInput}
              autoCapitalize="none"
            />
          </View>

          <FieldLabel label="Activity Type" />
          <WebSelectField
            value={typeFilter}
            options={typeOptions}
            onChange={(value) => {
              setTypeFilter(value || "__all__");
              setPage(1);
            }}
            placeholder="All activity types"
            searchPlaceholder="Search activity types..."
            compact
          />

          <Text style={styles.resultCount}>
            {filtered.length} program{filtered.length === 1 ? "" : "s"}
          </Text>

          {loading ? <LoadingState label="Loading programs..." /> : null}
          {!loading && programs.length === 0 ? (
            <EmptyState
              icon="agriculture"
              title="No programs yet"
              message={`Tap "${addLabel}" to create the first program.`}
            />
          ) : null}
          {!loading && programs.length > 0 && filtered.length === 0 ? (
            <EmptyState
              icon="search-off"
              title="No matching programs"
              message="No programs match your search or filter."
            />
          ) : null}
          {!loading ? pagedPrograms.map(renderCard) : null}

          {!loading && filtered.length > 0 ? (
            <Pagination
              currentPage={safePage}
              totalItems={filtered.length}
              perPage={PAGE_SIZE}
              onPageChange={setPage}
            />
          ) : null}
        </View>
      </ScrollView>

      <ProgramFormModal
        visible={showAdd}
        mode="add"
        category={category}
        onClose={() => setShowAdd(false)}
        onSaved={afterChange}
        notify={notify}
      />
      <ProgramFormModal
        visible={Boolean(editProgram)}
        mode="edit"
        program={editProgram}
        onClose={() => setEditProgram(null)}
        onSaved={afterChange}
        notify={notify}
      />
      <ManageTypesModal
        visible={showTypes}
        category={category === "NON_FARM" ? "NON_FARM" : "FARM"}
        onClose={() => setShowTypes(false)}
        onChanged={afterChange}
        notify={notify}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background },
  content: { padding: 16, paddingBottom: 36 },
  backLink: { flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 10 },
  backText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.7, color: "#64748b" },
  headingRow: { flexDirection: "row", alignItems: "flex-end", gap: 10 },
  title: { fontSize: 25, fontWeight: "800", color: UI.text, letterSpacing: -0.4 },
  description: { fontSize: 13, color: "#475569", lineHeight: 19, marginTop: 5 },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12, marginBottom: 12 },
  kpiRow: { flexDirection: "row", gap: 8, marginBottom: 12 },
  kpiCard: {
    flex: 1,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 11,
    paddingHorizontal: 10,
    paddingVertical: 11,
  },
  kpiLabel: { fontSize: 9.5, fontWeight: "800", letterSpacing: 0.5, color: "#64748b", textTransform: "uppercase" },
  kpiValue: { fontSize: 21, fontWeight: "800", color: UI.text, marginTop: 4 },
  listPanel: {
    backgroundColor: "#fff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 14,
  },
  panelTitle: { fontSize: 15, fontWeight: "800", color: UI.text, marginBottom: 10 },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 10,
    paddingHorizontal: 11,
    marginBottom: 12,
  },
  searchInput: { flex: 1, height: 42, fontSize: 14, color: UI.text },
  resultCount: { fontSize: 11, fontWeight: "700", color: "#64748b", marginBottom: 8 },
  programCard: {
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 12,
    padding: 13,
    marginBottom: 11,
    backgroundColor: "#fbfdfc",
  },
  cardEditButton: {
    position: "absolute",
    top: 8,
    right: 8,
    zIndex: 2,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  cardTitle: { fontSize: 15, fontWeight: "800", color: UI.text, marginTop: 7, paddingRight: 28 },
  cardDescription: { fontSize: 12.5, color: "#64748b", lineHeight: 18, marginTop: 4 },
  chipsRow: { flexDirection: "row", flexWrap: "wrap", gap: 5, marginTop: 8 },
  cardStats: {
    flexDirection: "row",
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: "#eef2f7",
    marginTop: 10,
    paddingTop: 9,
  },
  statLabel: { fontSize: 9.5, fontWeight: "800", letterSpacing: 0.5, color: "#64748b", textTransform: "uppercase" },
  statValue: { fontSize: 12.5, fontWeight: "800", color: UI.text, marginTop: 2 },
});
