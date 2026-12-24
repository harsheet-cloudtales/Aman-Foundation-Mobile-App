import { EducationSelect } from "@/components/education/EducationSelect";
import {
  EDU,
  EDU_SHADOW,
  EDU_SHADOW_LG,
} from "@/components/education/educationTheme";
import { Avatar } from "@/components/ui/Avatar";
import { ErrorNotice, LoadingState } from "@/components/ui/kit";
import { Pagination } from "@/components/ui/Pagination";
import { errorMessage } from "@/lib/format";
import {
  ALL_DISTRICTS,
  ALL_LOCATIONS,
  ALL_MIGRATED,
  ALL_PROGRAMS,
  ALL_TIERS,
  buildDistrictOptions,
  buildLocationOptions,
  buildProgramOptions,
  buildTierOptions,
  countActiveFilters,
  filterParticipants,
  mapBeneficiaries,
  MIGRATED_OPTIONS,
  SORT_OPTIONS,
  sortParticipants,
  type MigratedFilter,
  type ParticipantDirectoryItem,
  type ParticipantListFilters,
  type ParticipantSort,
  type ParticipantSortKey,
} from "@/lib/participants/directory";
import {
  participantsApi,
  type LivelihoodProgramSummary,
} from "@/lib/services/participants";
import { useAuth } from "@/lib/useAuth";
import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { ParticipantAddModal } from "./ParticipantAddModal";

const ITEMS_PER_PAGE = 10;

type ToastTone = "success" | "error" | "info";

/**
 * Mobile port of aman_foundation/src/app/participants/page.js.
 * Keeps the web registry's data mapping, filters, sorting, pagination and Add
 * Participant flow while rendering the web mobile card-table as stacked cards.
 */
export default function ParticipantDirectoryScreen() {
  const router = useRouter();
  const { user, isLoading: authLoading, can } = useAuth();

  const permissionsReady =
    Boolean(user?.permissions) || (!authLoading && Boolean(user));
  const canBrowseDirectory = permissionsReady && can("participants", "READ");
  const canAddParticipant = permissionsReady && can("livelihood", "WRITE");

  const [beneficiaries, setBeneficiaries] = useState<
    ParticipantDirectoryItem[]
  >([]);
  const [programs, setPrograms] = useState<LivelihoodProgramSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [locationFilter, setLocationFilter] = useState(ALL_LOCATIONS);
  const [districtFilter, setDistrictFilter] = useState(ALL_DISTRICTS);
  const [tierFilter, setTierFilter] = useState(ALL_TIERS);
  const [programFilter, setProgramFilter] = useState(ALL_PROGRAMS);
  const [migratedFilter, setMigratedFilter] =
    useState<MigratedFilter>(ALL_MIGRATED);
  const [sort, setSort] = useState<ParticipantSort>({
    key: "name",
    dir: "asc",
  });
  const [currentPage, setCurrentPage] = useState(1);

  const [showAddModal, setShowAddModal] = useState(false);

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

  useEffect(
    () => () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    },
    [],
  );

  const load = useCallback(async (silent = false) => {
    const requestId = loadRequestRef.current + 1;
    loadRequestRef.current = requestId;
    if (!silent) setLoading(true);
    setError(null);

    try {
      const [beneficiariesResponse, programsResponse] = await Promise.all([
        participantsApi.list(),
        participantsApi.programs().catch(() => null),
      ]);
      if (loadRequestRef.current !== requestId) return;

      if (beneficiariesResponse?.success === false) {
        throw new Error(
          beneficiariesResponse.error || "Could not load participants.",
        );
      }

      setBeneficiaries(mapBeneficiaries(beneficiariesResponse.data || []));
      if (programsResponse?.success) {
        setPrograms(programsResponse.data?.programs || []);
      }
    } catch (err) {
      if (loadRequestRef.current !== requestId) return;
      setError(errorMessage(err, "Could not load participants."));
    } finally {
      if (loadRequestRef.current === requestId) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!permissionsReady) return;
      if (!canBrowseDirectory) {
        setLoading(false);
        return;
      }
      void load();
    }, [permissionsReady, canBrowseDirectory, load]),
  );

  const handleRefresh = () => {
    setRefreshing(true);
    void load(true);
  };

  const resetPage = () => setCurrentPage(1);

  const clearFilters = () => {
    setSearchQuery("");
    setTierFilter(ALL_TIERS);
    setProgramFilter(ALL_PROGRAMS);
    setLocationFilter(ALL_LOCATIONS);
    setDistrictFilter(ALL_DISTRICTS);
    setMigratedFilter(ALL_MIGRATED);
    setSort({ key: "name", dir: "asc" });
    setCurrentPage(1);
  };

  const locationOptions = useMemo(
    () => buildLocationOptions(beneficiaries),
    [beneficiaries],
  );
  const districtOptions = useMemo(
    () => buildDistrictOptions(beneficiaries),
    [beneficiaries],
  );
  const tierOptions = useMemo(
    () => buildTierOptions(beneficiaries),
    [beneficiaries],
  );
  const programOptions = useMemo(
    () => buildProgramOptions(programs),
    [programs],
  );

  const filters = useMemo<ParticipantListFilters>(
    () => ({
      searchQuery,
      tierFilter,
      programFilter,
      locationFilter,
      districtFilter,
      migratedFilter,
    }),
    [
      searchQuery,
      tierFilter,
      programFilter,
      locationFilter,
      districtFilter,
      migratedFilter,
    ],
  );

  const filteredBeneficiaries = useMemo(
    () => filterParticipants(beneficiaries, filters),
    [beneficiaries, filters],
  );
  const sortedBeneficiaries = useMemo(
    () => sortParticipants(filteredBeneficiaries, sort),
    [filteredBeneficiaries, sort],
  );

  const totalPages = Math.max(
    1,
    Math.ceil(sortedBeneficiaries.length / ITEMS_PER_PAGE),
  );
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const paginatedBeneficiaries = sortedBeneficiaries.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE,
  );

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  const activeFilterCount = countActiveFilters(filters);

  const handleSortKeyChange = (value: string) => {
    const key = value as ParticipantSortKey;
    setSort((previous) => ({
      key,
      dir: previous.key === key ? previous.dir : "asc",
    }));
    setCurrentPage(1);
  };

  const toggleSortDirection = () => {
    setSort((previous) => ({
      ...previous,
      dir: previous.dir === "asc" ? "desc" : "asc",
    }));
    setCurrentPage(1);
  };

  const openProfile = (id: string) => {
    router.push(`/participant/${encodeURIComponent(id)}` as never);
  };

  if (!permissionsReady) {
    return (
      <View style={styles.root}>
        <LoadingState label="Loading participants..." />
      </View>
    );
  }

  if (!canBrowseDirectory) {
    return (
      <View style={styles.root}>
        <ScrollView contentContainerStyle={styles.content}>
          <TouchableOpacity
            style={styles.backLink}
            onPress={() => router.push("/livelihood_management_hub" as never)}
            activeOpacity={0.7}
          >
            <MaterialIcons name="arrow-back" size={16} color={EDU.slate500} />
            <Text style={styles.backLinkText}>Back to Livelihood Hub</Text>
          </TouchableOpacity>
          <ErrorNotice message="You do not have permission to view participants." />
        </ScrollView>
      </View>
    );
  }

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
            onRefresh={handleRefresh}
            colors={[EDU.primary]}
            tintColor={EDU.primary}
          />
        }
      >
        <TouchableOpacity
          style={styles.backLink}
          onPress={() => router.push("/livelihood_management_hub" as never)}
          activeOpacity={0.7}
        >
          <MaterialIcons name="arrow-back" size={16} color={EDU.slate500} />
          <Text style={styles.backLinkText}>Back to Livelihood Hub</Text>
        </TouchableOpacity>

        <View style={styles.header}>
          <Text style={styles.eyebrow}>Livelihood Database</Text>
          <Text style={styles.pageTitle}>Participants Master Registry</Text>
          <Text style={styles.pageDescription}>
            District, location, programs and resilience indexes for every
            household in Kalgachia, Assam.
          </Text>

          <View style={styles.searchRow}>
            <MaterialIcons
              name="search"
              size={18}
              color={EDU.onSurfaceVariant}
              style={styles.searchIcon}
            />
            <TextInput
              value={searchQuery}
              onChangeText={(value) => {
                setSearchQuery(value);
                resetPage();
              }}
              placeholder="Search participants..."
              placeholderTextColor="rgba(61,73,69,0.7)"
              style={styles.searchInput}
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Search participants"
            />
            {searchQuery ? (
              <TouchableOpacity
                onPress={() => {
                  setSearchQuery("");
                  resetPage();
                }}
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

          <View style={styles.headerActions}>
            <TouchableOpacity
              activeOpacity={0.75}
              style={styles.villageButton}
              onPress={() => router.push("/village-assessments" as never)}
              accessibilityRole="button"
              accessibilityLabel="Village Assessments"
            >
              <MaterialIcons
                name="assignment"
                size={16}
                color={EDU.primary}
              />
              <Text style={styles.villageButtonText}>Village Assessments</Text>
            </TouchableOpacity>
            {canAddParticipant ? (
              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.addButton}
                onPress={() => setShowAddModal(true)}
                accessibilityRole="button"
                accessibilityLabel="Add Participant"
              >
                <MaterialIcons name="person-add" size={16} color="#ffffff" />
                <Text style={styles.addButtonText}>Add Participant</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <View style={styles.filterCard}>
          <View style={styles.registryHeader}>
            <View style={styles.registryTitleRow}>
              <Text style={styles.registryTitle}>Participant Registry</Text>
              <Text style={styles.registryCount}>
                {filteredBeneficiaries.length} of {beneficiaries.length}
              </Text>
            </View>
            <View style={styles.registryActions}>
              {activeFilterCount > 0 ? (
                <Text style={styles.activeFilterText}>
                  {activeFilterCount} filter
                  {activeFilterCount === 1 ? "" : "s"} active
                </Text>
              ) : null}
              <TouchableOpacity
                onPress={clearFilters}
                activeOpacity={0.7}
                hitSlop={6}
              >
                <Text style={styles.clearText}>Clear</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.filterGrid}>
            <EducationSelect
              value={locationFilter}
              options={locationOptions}
              onChange={(value) => {
                setLocationFilter(value || ALL_LOCATIONS);
                resetPage();
              }}
              title="Location"
              placeholder="All Locations"
              searchable
              searchPlaceholder="Search locations..."
              emptyText="No locations found"
              style={styles.filterControlHalf}
            />
            <EducationSelect
              value={districtFilter}
              options={districtOptions}
              onChange={(value) => {
                setDistrictFilter(value || ALL_DISTRICTS);
                resetPage();
              }}
              title="District"
              placeholder="All Districts"
              searchable
              searchPlaceholder="Search districts..."
              emptyText="No districts found"
              style={styles.filterControlHalf}
            />
            <EducationSelect
              value={tierFilter}
              options={tierOptions}
              onChange={(value) => {
                setTierFilter(value || ALL_TIERS);
                resetPage();
              }}
              title="Tier"
              placeholder="All Tiers"
              searchable
              searchPlaceholder="Search tiers..."
              emptyText="No tiers found"
              style={styles.filterControlHalf}
            />
            <EducationSelect
              value={programFilter}
              options={programOptions}
              onChange={(value) => {
                setProgramFilter(value || ALL_PROGRAMS);
                resetPage();
              }}
              title="Program"
              placeholder="All Programs"
              searchable
              searchPlaceholder="Search programs..."
              emptyText="No programs found"
              style={styles.filterControlHalf}
            />
            <EducationSelect
              value={migratedFilter}
              options={MIGRATED_OPTIONS}
              onChange={(value) => {
                setMigratedFilter((value || ALL_MIGRATED) as MigratedFilter);
                resetPage();
              }}
              title="Status"
              placeholder="All Status"
              searchable
              searchPlaceholder="Search status..."
              emptyText="No statuses found"
              style={styles.filterControlHalf}
            />
          </View>

          <View style={styles.sortRow}>
            <Text style={styles.sortLabel}>Sort by</Text>
            <EducationSelect
              value={sort.key}
              options={SORT_OPTIONS}
              onChange={handleSortKeyChange}
              title="Sort by"
              searchable={false}
              style={styles.sortSelect}
            />
            <TouchableOpacity
              activeOpacity={0.75}
              style={styles.sortDirectionButton}
              onPress={toggleSortDirection}
              accessibilityRole="button"
              accessibilityLabel={`Sort ${sort.dir === "asc" ? "ascending" : "descending"}`}
            >
              <MaterialIcons
                name={sort.dir === "asc" ? "arrow-upward" : "arrow-downward"}
                size={14}
                color={EDU.primary}
              />
              <Text style={styles.sortDirectionText}>
                {sort.dir === "asc" ? "Asc" : "Desc"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.dataContainer}>
          {loading ? (
            <View style={styles.stateBox}>
              <LoadingState label="Loading participants..." />
            </View>
          ) : null}

          {!loading && error ? (
            <View style={styles.stateBox}>
              <ErrorNotice message={error} onRetry={() => void load()} />
            </View>
          ) : null}

          {!loading && !error && filteredBeneficiaries.length === 0 ? (
            <Text style={styles.emptyText}>
              {beneficiaries.length === 0
                ? "No participants registered yet."
                : "No participant records match the selected filters."}
            </Text>
          ) : null}

          {!loading && !error
            ? paginatedBeneficiaries.map((person) => (
                <ParticipantCard
                  key={person.id}
                  person={person}
                  onOpen={() => openProfile(person.id)}
                />
              ))
            : null}

          {!loading && !error && sortedBeneficiaries.length > 0 ? (
            <View style={styles.paginationWrap}>
              <Pagination
                currentPage={safePage}
                totalItems={sortedBeneficiaries.length}
                perPage={ITEMS_PER_PAGE}
                onPageChange={setCurrentPage}
              />
            </View>
          ) : null}
        </View>
      </ScrollView>

      <ParticipantAddModal
        visible={showAddModal}
        onClose={() => setShowAddModal(false)}
        onCreated={async () => {
          await load(true);
        }}
        onNotify={notify}
      />

      {toast ? (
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
      ) : null}
    </View>
  );
}

function ParticipantCard({
  person,
  onOpen,
}: {
  person: ParticipantDirectoryItem;
  onOpen: () => void;
}) {
  const visiblePrograms = person.programs.slice(0, 2);
  const remainingPrograms = person.programs.slice(2);

  return (
    <Pressable
      onPress={onOpen}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityLabel={`Open participant ${person.name}`}
    >
      <View style={styles.cardTop}>
        <Avatar
          src={person.photoUrl}
          name={person.name}
          size={36}
          backgroundColor="rgba(0,104,87,0.1)"
          color={EDU.primary}
          fontSize={12}
        />
        <View style={styles.cardIdentity}>
          <Text style={styles.cardName} numberOfLines={1}>
            {person.name}
          </Text>
          <Text style={styles.cardId} numberOfLines={1}>
            ID: {person.enrolmentId || "—"}
          </Text>
        </View>
        <View style={styles.tierBadge}>
          <Text style={styles.tierBadgeText} numberOfLines={1}>
            {person.tier || "—"}
          </Text>
        </View>
      </View>

      <View style={styles.cardGrid}>
        <View style={styles.infoCell}>
          <Text style={styles.cellLabel}>District</Text>
          <Text style={styles.cellValue}>{person.district}</Text>
        </View>
        <View style={styles.infoCell}>
          <Text style={styles.cellLabel}>Location</Text>
          <Text style={styles.cellValue}>{person.location}</Text>
          <Text style={styles.incomeText}>{person.income}</Text>
        </View>
      </View>

      <View style={styles.programBlock}>
        <Text style={styles.cellLabel}>Program Linkage</Text>
        {person.programs.length > 0 ? (
          <View style={styles.programChips}>
            {visiblePrograms.map((program, index) => (
              <View key={`${program}-${index}`} style={styles.programChip}>
                <Text style={styles.programChipText} numberOfLines={1}>
                  {program}
                </Text>
              </View>
            ))}
            {remainingPrograms.length > 0 ? (
              <TouchableOpacity
                activeOpacity={0.7}
                style={styles.moreProgramChip}
                onPress={() => Alert.alert("Program Linkage", remainingPrograms.join(", "))}
                accessibilityLabel={`${remainingPrograms.length} more programs`}
              >
                <Text style={styles.moreProgramChipText}>
                  +{remainingPrograms.length}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : (
          <Text style={styles.emptyDash}>—</Text>
        )}
      </View>

      <View style={styles.cardFooter}>
        <View style={styles.kyrBlock}>
          <Text style={styles.cellLabel}>KYR Index</Text>
          {person.resilienceScore !== null &&
          person.resilienceScore !== undefined ? (
            <View style={styles.kyrValueRow}>
              <MaterialIcons
                name="trending-up"
                size={16}
                color={EDU.primary}
              />
              <Text style={styles.kyrScore}>
                {person.resilienceScore} / 100
              </Text>
            </View>
          ) : (
            <View style={styles.kyrValueRow}>
              <MaterialIcons
                name="pending"
                size={16}
                color={EDU.onSurfaceVariant}
              />
              <Text style={styles.kyrPending}>Not calculated</Text>
            </View>
          )}
        </View>

        <TouchableOpacity
          onPress={onOpen}
          style={styles.viewButton}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel={`View ${person.name}`}
        >
          <Text style={styles.viewButtonText}>View</Text>
          <MaterialIcons name="chevron-right" size={16} color={EDU.primary} />
        </TouchableOpacity>
      </View>
    </Pressable>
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
    marginBottom: 14,
  },
  backLinkText: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: "700",
    letterSpacing: 1.1,
    textTransform: "uppercase",
    color: EDU.slate500,
  },
  header: { marginBottom: 18, gap: 10 },
  eyebrow: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 0.55,
    textTransform: "uppercase",
    color: EDU.primary,
  },
  pageTitle: {
    fontSize: 24,
    lineHeight: 29,
    fontWeight: "700",
    letterSpacing: -0.24,
    color: EDU.onSurface,
  },
  pageDescription: {
    fontSize: 14,
    lineHeight: 21,
    color: EDU.onSurfaceVariant,
    maxWidth: 672,
  },
  searchRow: {
    position: "relative",
    justifyContent: "center",
    marginTop: 4,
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
  headerActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    marginTop: 2,
  },
  villageButton: {
    minHeight: 38,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(0,104,87,0.3)",
    backgroundColor: EDU.surfaceContainerLowest,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  villageButtonText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
    color: EDU.primary,
  },
  addButton: {
    minHeight: 38,
    borderRadius: 999,
    backgroundColor: EDU.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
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
  filterCard: {
    borderRadius: 16,
    backgroundColor: EDU.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.16)",
    padding: 14,
    marginBottom: 14,
    ...EDU_SHADOW,
  },
  registryHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    marginBottom: 12,
  },
  registryTitleRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 8,
    flexShrink: 1,
  },
  registryTitle: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "700",
    color: EDU.onSurface,
  },
  registryCount: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "600",
    color: EDU.onSurfaceVariant,
  },
  registryActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  activeFilterText: {
    fontSize: 10.5,
    lineHeight: 14,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: EDU.primary,
  },
  clearText: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: EDU.primary,
  },
  filterGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 8,
  },
  filterControlHalf: {
    width: "48%",
    minHeight: 32,
    backgroundColor: EDU.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    paddingLeft: 12,
    paddingRight: 8,
  },
  sortRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: EDU.surfaceContainerLow,
  },
  sortLabel: {
    fontSize: 10.5,
    lineHeight: 14,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  sortSelect: {
    flex: 1,
    minHeight: 32,
    backgroundColor: EDU.surfaceContainer,
  },
  sortDirectionButton: {
    minHeight: 32,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(0,104,87,0.3)",
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    backgroundColor: EDU.surfaceContainerLowest,
  },
  sortDirectionText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: "700",
    color: EDU.primary,
  },
  dataContainer: {
    borderRadius: 16,
    backgroundColor: EDU.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.16)",
    paddingHorizontal: 12,
    paddingBottom: 4,
    ...EDU_SHADOW,
  },
  stateBox: { paddingVertical: 8 },
  emptyText: {
    paddingHorizontal: 12,
    paddingVertical: 40,
    textAlign: "center",
    fontSize: 13,
    lineHeight: 19,
    color: EDU.onSurfaceVariant,
  },
  card: {
    marginTop: 12,
    padding: 13,
    borderWidth: 1,
    borderColor: EDU.surfaceContainerHighest,
    borderRadius: 14,
    backgroundColor: EDU.surfaceContainerLowest,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  cardIdentity: { flex: 1, minWidth: 0 },
  cardName: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "700",
    color: EDU.onSurface,
  },
  cardId: {
    marginTop: 1,
    fontSize: 11,
    lineHeight: 15,
    color: EDU.onSurfaceVariant,
  },
  tierBadge: {
    maxWidth: 92,
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainer,
    paddingHorizontal: 9,
    paddingVertical: 4,
    flexShrink: 0,
  },
  tierBadgeText: {
    fontSize: 10.5,
    lineHeight: 14,
    fontWeight: "700",
    color: EDU.onSurface,
  },
  cardGrid: {
    flexDirection: "row",
    gap: 12,
    marginTop: 12,
  },
  infoCell: { flex: 1, minWidth: 0 },
  cellLabel: {
    fontSize: 9.5,
    lineHeight: 13,
    fontWeight: "700",
    letterSpacing: 0.55,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
    marginBottom: 3,
  },
  cellValue: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: "600",
    color: EDU.onSurface,
  },
  incomeText: {
    marginTop: 2,
    fontSize: 11,
    lineHeight: 15,
    color: EDU.onSurfaceVariant,
  },
  programBlock: {
    marginTop: 12,
  },
  programChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  programChip: {
    maxWidth: 150,
    borderRadius: 4,
    backgroundColor: "rgba(124,248,218,0.22)",
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  programChipText: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "700",
    letterSpacing: 0.45,
    textTransform: "uppercase",
    color: EDU.onPrimaryFixed,
  },
  moreProgramChip: {
    borderRadius: 4,
    backgroundColor: EDU.surfaceContainerHigh,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  moreProgramChipText: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "700",
    letterSpacing: 0.45,
    color: EDU.onSurfaceVariant,
  },
  emptyDash: {
    fontSize: 13,
    lineHeight: 18,
    color: EDU.onSurfaceVariant,
  },
  cardFooter: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: EDU.surfaceContainerLow,
  },
  kyrBlock: { flex: 1, minWidth: 0 },
  kyrValueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  kyrScore: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "700",
    color: EDU.onSurface,
  },
  kyrPending: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "600",
    color: EDU.onSurfaceVariant,
  },
  viewButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 1,
    borderRadius: 999,
    paddingLeft: 10,
    paddingRight: 4,
    paddingVertical: 6,
    backgroundColor: "rgba(0,104,87,0.05)",
  },
  viewButtonText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "700",
    color: EDU.primary,
  },
  paginationWrap: {
    marginHorizontal: -4,
    marginTop: 4,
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
