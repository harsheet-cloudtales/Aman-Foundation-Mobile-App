import { Avatar } from "@/components/ui/Avatar";
import { ErrorNotice, LoadingState } from "@/components/ui/kit";
import { api } from "@/lib/api";
import {
  deriveAcademicStatus,
  getAcademicStatusColors,
  getAttendanceColors,
  PERFORMANCE_FILTERS,
} from "@/lib/education/academicStatus";
import { currentSession, recentSessions } from "@/lib/education/assessmentOptions";
import { exportRowsToXlsx } from "@/lib/education/export";
import {
  buildStudentExportRows,
  getStudentAvatarColors,
  getStudentInitials,
  GRADE_FILTER_OPTIONS,
  studentUnitOf,
  type DirectoryUnit,
  type StudentAssessmentSummary,
  type StudentKind,
  type StudentRow,
} from "@/lib/education/students";
import { errorMessage } from "@/lib/format";
import { useAuth } from "@/lib/useAuth";
import { MaterialIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { EducationSelect } from "./EducationSelect";
import { EDU, EDU_SHADOW, EDU_SHADOW_LG } from "./educationTheme";
import { OrgLearningLevelsPanel } from "./OrgLearningLevelsPanel";
import { StudentFormModal } from "./StudentFormModal";
import { StudentGrowthModal } from "./StudentGrowthChart";
import { StudentLearningProgressCell } from "./StudentLearningProgressCell";

const ITEMS_PER_PAGE = 10;

interface GrowthTarget {
  summary: StudentAssessmentSummary;
  student: StudentRow;
}

type ToastTone = "success" | "error" | "info";

/**
 * Web-parity directory for both Students and After School Students.
 * Mirrors aman_foundation/src/app/education/students/page.js and
 * aman_foundation/src/app/education/after-school-students/page.js, including
 * the web app's <768px mobile card-table layout.
 */
export default function StudentDirectoryScreen({ kind }: { kind: StudentKind }) {
  const router = useRouter();
  const { can } = useAuth();
  const isAfterSchool = kind === "after-school";

  const pageKey = isAfterSchool
    ? "education-after-school-students"
    : "education-students";
  const endpoint = isAfterSchool ? "/api/after-school-students" : "/api/students";
  const unitEndpoint = isAfterSchool ? "/api/after-school-centres" : "/api/schools";
  const routePrefix = isAfterSchool ? "/after-school-student" : "/student";
  const allUnitsValue = isAfterSchool ? "All Centres" : "All Schools";

  const [students, setStudents] = useState<StudentRow[]>([]);
  const [units, setUnits] = useState<DirectoryUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [gradeFilter, setGradeFilter] = useState("All Grades");
  const [performanceFilter, setPerformanceFilter] = useState("All Performance");
  const [unitFilter, setUnitFilter] = useState(allUnitsValue);
  const [migratedFilter, setMigratedFilter] = useState("All");
  const [fellowFilter, setFellowFilter] = useState("All Fellows");
  const [session, setSession] = useState(() => currentSession());
  const sessions = useMemo(() => recentSessions(4), []);

  const [showAddModal, setShowAddModal] = useState(false);
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);
  const [growthTarget, setGrowthTarget] = useState<GrowthTarget | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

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

  // Keep the filter aligned if the same component instance ever changes kind.
  useEffect(() => {
    setUnitFilter(allUnitsValue);
    setCurrentPage(1);
  }, [allUnitsValue]);

  const load = useCallback(
    async (silent = false) => {
      const requestId = loadRequestRef.current + 1;
      loadRequestRef.current = requestId;
      if (!silent) setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          assessments: "1",
          session,
        });
        const [studentsResponse, unitsResponse] = await Promise.all([
          api.get<{ success: boolean; data?: StudentRow[] }>(
            `${endpoint}?${params.toString()}`,
          ),
          api.get<{ success: boolean; data?: DirectoryUnit[] }>(unitEndpoint),
        ]);
        if (loadRequestRef.current !== requestId) return;
        setStudents(studentsResponse.data || []);
        setUnits(unitsResponse.data || []);
      } catch (err) {
        if (loadRequestRef.current !== requestId) return;
        setError(errorMessage(err, "Could not load students."));
      } finally {
        if (loadRequestRef.current === requestId) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [endpoint, session, unitEndpoint],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const handleRefresh = () => {
    setRefreshing(true);
    void load(true);
  };

  const handleSessionChange = (next: string) => {
    setSession(next);
    setCurrentPage(1);
  };

  const clearFilters = () => {
    setGradeFilter("All Grades");
    setPerformanceFilter("All Performance");
    setUnitFilter(allUnitsValue);
    if (!isAfterSchool) setMigratedFilter("All");
    setFellowFilter("All Fellows");
    setSearchQuery("");
    setCurrentPage(1);
  };

  const fellowOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const student of students) {
      if (student.fellow?.id) {
        map.set(student.fellow.id, student.fellow.name || "");
      }
    }
    return Array.from(map, ([id, name]) => ({ id, name })).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }, [students]);

  const filteredStudents = useMemo(() => {
    const term = searchQuery.toLowerCase();
    return students.filter((student) => {
      const unit = studentUnitOf(student, kind);
      const matchesSearch =
        (student.name || "").toLowerCase().includes(term) ||
        (unit?.name || "").toLowerCase().includes(term) ||
        (student.studentId || "").toLowerCase().includes(term);

      const matchesGrade =
        gradeFilter === "All Grades" ||
        String(student.grade || "").trim() === gradeFilter;

      const matchesPerformance =
        performanceFilter === "All Performance" ||
        deriveAcademicStatus(
          Number(student.attendance) > 0 ? student.attendance : null,
        ) === performanceFilter;

      const matchesUnit =
        unitFilter === allUnitsValue || (unit?.id || "") === unitFilter;

      const matchesMigrated =
        isAfterSchool ||
        migratedFilter === "All" ||
        (migratedFilter === "Migrated" && student.isMigrated === true) ||
        (migratedFilter === "Not Migrated" && !student.isMigrated);

      const matchesFellow =
        fellowFilter === "All Fellows" ||
        (student.fellow?.id || "") === fellowFilter;

      return (
        matchesSearch &&
        matchesGrade &&
        matchesPerformance &&
        matchesUnit &&
        matchesMigrated &&
        matchesFellow
      );
    });
  }, [
    students,
    searchQuery,
    gradeFilter,
    performanceFilter,
    unitFilter,
    migratedFilter,
    fellowFilter,
    isAfterSchool,
    kind,
    allUnitsValue,
  ]);

  const sortedStudents = useMemo(() => {
    return [...filteredStudents].sort((a, b) =>
      (a.name || "").toLowerCase().localeCompare((b.name || "").toLowerCase()),
    );
  }, [filteredStudents]);

  const totalPages = Math.max(
    1,
    Math.ceil(sortedStudents.length / ITEMS_PER_PAGE),
  );
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const paginatedStudents = sortedStudents.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE,
  );

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  const handleExport = async () => {
    if (filteredStudents.length === 0) {
      notify("No student records to export.", "info");
      return;
    }
    try {
      const rows = buildStudentExportRows(kind, filteredStudents);
      const date = new Date().toISOString().split("T")[0];
      await exportRowsToXlsx({
        rows,
        sheetName: "Students",
        filename: `${
          isAfterSchool ? "after_school_students_export" : "students_export"
        }_${date}.xlsx`,
      });
    } catch (err) {
      console.error("Failed to export students:", err);
      notify("Failed to export students. Please try again.", "error");
    }
  };

  const unitFilterOptions = [
    { label: allUnitsValue, value: allUnitsValue },
    ...units.map((unit) => ({ label: unit.name, value: unit.id })),
  ];

  const gradeSelectOptions = GRADE_FILTER_OPTIONS.map((value) => ({
    label: value,
    value,
  }));
  const performanceSelectOptions = PERFORMANCE_FILTERS.map((value) => ({
    label: value,
    value,
  }));
  const migratedSelectOptions = ["All", "Not Migrated", "Migrated"].map(
    (value) => ({ label: value, value }),
  );
  const fellowSelectOptions = [
    { label: "All Fellows", value: "All Fellows" },
    ...fellowOptions.map((fellow) => ({ label: fellow.name, value: fellow.id })),
  ];

  const setAndResetPage = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setCurrentPage(1);
  };

  const canAdd = can(pageKey, "WRITE");

  const filterControlStyle = isAfterSchool
    ? styles.filterControlFull
    : styles.filterControlHalf;

  const filterControls = [
    <EducationSelect
      key="grade"
      value={gradeFilter}
      options={gradeSelectOptions}
      onChange={setAndResetPage(setGradeFilter)}
      title="Grade"
      variant="pill"
      style={filterControlStyle}
    />,
    <EducationSelect
      key="performance"
      value={performanceFilter}
      options={performanceSelectOptions}
      onChange={setAndResetPage(setPerformanceFilter)}
      title="Performance"
      variant="pill"
      style={filterControlStyle}
    />,
    ...(!isAfterSchool
      ? [
          <EducationSelect
            key="migrated"
            value={migratedFilter}
            options={migratedSelectOptions}
            onChange={setAndResetPage(setMigratedFilter)}
            title="Migrated"
            variant="pill"
            style={filterControlStyle}
          />,
        ]
      : []),
    <EducationSelect
      key="unit"
      value={unitFilter}
      options={unitFilterOptions}
      onChange={setAndResetPage(setUnitFilter)}
      title={isAfterSchool ? "Centre" : "School"}
      variant="pill"
      style={filterControlStyle}
      searchable
      searchPlaceholder={
        isAfterSchool ? "Search centres..." : "Search schools..."
      }
      emptyText={isAfterSchool ? "No centres found" : "No schools found"}
    />,
    <EducationSelect
      key="fellow"
      value={fellowFilter}
      options={fellowSelectOptions}
      onChange={setAndResetPage(setFellowFilter)}
      title="Fellow"
      variant="pill"
      style={filterControlStyle}
    />,
  ];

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
          onPress={() => router.push("/education_management_hub" as never)}
          activeOpacity={0.7}
        >
          <MaterialIcons name="arrow-back" size={16} color={EDU.slate500} />
          <Text style={styles.backLinkText}>Back to Education Hub</Text>
        </TouchableOpacity>

        <View style={styles.header}>
          <View>
            <Text style={styles.pageTitle}>
              {isAfterSchool
                ? "After School Students Directory"
                : "Students Directory"}
            </Text>
            <Text style={styles.pageDescription}>
              {isAfterSchool
                ? "Manage after school learners, track attendance and academic progress across community learning centres."
                : "Manage enrolled students, track academic progress, and monitor school linkages across all program areas."}
            </Text>
          </View>

          <View style={styles.headerActions}>
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => void handleExport()}
              style={styles.exportButton}
              accessibilityRole="button"
              accessibilityLabel="Export students"
            >
              <MaterialIcons name="download" size={16} color={EDU.onSurface} />
              <Text style={styles.exportButtonText}>Export</Text>
            </TouchableOpacity>
            {canAdd ? (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setShowAddModal(true)}
                style={styles.addButton}
                accessibilityRole="button"
                accessibilityLabel="Add Student"
              >
                <MaterialIcons name="add" size={16} color="#ffffff" />
                <Text style={styles.addButtonText}>Add Student</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <OrgLearningLevelsPanel
          students={filteredStudents}
          session={session}
          sessions={sessions}
          onSessionChange={handleSessionChange}
          onNotify={(message) => notify(message, "error")}
        />

        <View style={styles.bento}>
          <View style={styles.totalCard}>
            <LinearGradient
              colors={["rgba(243,244,245,0.5)", "rgba(237,238,239,0.5)"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.totalCardContent}>
              <Text style={styles.totalLabel}>Total Enrolled</Text>
              <Text style={styles.totalValue}>
                {students.length.toLocaleString()}
              </Text>
              <View style={styles.totalHintRow}>
                <MaterialIcons
                  name={isAfterSchool ? "location-city" : "school"}
                  size={12}
                  color={EDU.primary}
                />
                <Text style={styles.totalHintText}>
                  {isAfterSchool
                    ? `Across ${units.length} learning ${
                        units.length === 1 ? "centre" : "centres"
                      }`
                    : `Across ${units.length} partner ${
                        units.length === 1 ? "school" : "schools"
                      }`}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.filterCard}>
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
                  setCurrentPage(1);
                }}
                placeholder="Search students..."
                placeholderTextColor="rgba(61,73,69,0.7)"
                style={styles.searchInput}
                autoCapitalize="none"
              />
            </View>
            <TouchableOpacity
              onPress={clearFilters}
              activeOpacity={0.7}
              style={styles.clearButton}
            >
              <Text style={styles.clearButtonText}>Clear filters</Text>
            </TouchableOpacity>

            <View
              style={[
                styles.filterGrid,
                isAfterSchool
                  ? styles.filterGridSingle
                  : styles.filterGridDouble,
              ]}
            >
              {filterControls}
            </View>
            <Text
              style={[
                styles.sessionCaption,
                isAfterSchool && { fontSize: 10 },
              ]}
            >
              Reading Fluency · Session {session}
            </Text>
          </View>
        </View>

        <View style={styles.dataContainer}>
          {loading ? (
            <View style={styles.stateBox}>
              <LoadingState label="Loading students..." />
            </View>
          ) : null}
          {!loading && error ? (
            <View style={styles.stateBox}>
              <ErrorNotice message={error} onRetry={() => void load()} />
            </View>
          ) : null}
          {!loading && !error && filteredStudents.length === 0 ? (
            <Text style={styles.emptyText}>
              No student records match the selected filters.
            </Text>
          ) : null}

          {!loading && !error
            ? paginatedStudents.map((student) => (
                <StudentDirectoryCard
                  key={student.id}
                  student={student}
                  kind={kind}
                  expanded={expandedStudentId === student.id}
                  onToggle={() =>
                    setExpandedStudentId((current) =>
                      current === student.id ? null : student.id,
                    )
                  }
                  onOpenProfile={() =>
                    router.push(`${routePrefix}/${student.id}` as never)
                  }
                  onViewGrowth={(summary) =>
                    setGrowthTarget({ summary, student })
                  }
                />
              ))
            : null}

          {!loading && !error ? (
            <DirectoryPagination
              currentPage={safePage}
              totalItems={sortedStudents.length}
              itemsPerPage={ITEMS_PER_PAGE}
              onPageChange={setCurrentPage}
            />
          ) : null}
        </View>
      </ScrollView>

      <StudentFormModal
        visible={showAddModal}
        kind={kind}
        units={units}
        onClose={() => setShowAddModal(false)}
        onCreated={async () => {
          await load(true);
        }}
        onNotify={notify}
      />

      <StudentGrowthModal
        visible={Boolean(growthTarget)}
        summary={growthTarget?.summary}
        studentName={growthTarget?.student?.name}
        session={session}
        onClose={() => setGrowthTarget(null)}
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

function StudentDirectoryCard({
  student,
  kind,
  expanded,
  onToggle,
  onOpenProfile,
  onViewGrowth,
}: {
  student: StudentRow;
  kind: StudentKind;
  expanded: boolean;
  onToggle: () => void;
  onOpenProfile: () => void;
  onViewGrowth: (summary: StudentAssessmentSummary) => void;
}) {
  const isAfterSchool = kind === "after-school";
  const unit = studentUnitOf(student, kind);
  const avatarColors = getStudentAvatarColors(student.name);
  const initials = getStudentInitials(student.name);

  const parsedAttendance =
    student.attendance === null ||
    student.attendance === undefined ||
    student.attendance === ""
      ? NaN
      : Number(student.attendance);
  const hasAttendance =
    Number.isFinite(parsedAttendance) && parsedAttendance > 0;
  const attendanceValue = hasAttendance ? parsedAttendance : null;
  const attendanceColors = getAttendanceColors(attendanceValue ?? 0);
  const academicStatus = deriveAcademicStatus(
    hasAttendance ? attendanceValue : null,
  );
  const statusColors = getAcademicStatusColors(academicStatus);

  const gradeAndPlace = isAfterSchool
    ? `${student.grade || student.gradeGroup || "—"} • ${
        student.district ||
        student.centre?.location ||
        "Community Learning Centre"
      }`
    : `${student.grade || "—"} • ${student.district || "Kalgachia"}`;

  return (
    <>
      <View style={styles.studentCard}>
        <Pressable onPress={onOpenProfile}>
          <View style={styles.studentTop}>
            <View
              style={[
                styles.avatarWrap,
                { backgroundColor: avatarColors.backgroundColor },
              ]}
            >
              <Avatar
                src={student.photoUrl}
                name={student.name}
                fallback={initials}
                size={36}
                fontSize={16}
                backgroundColor={avatarColors.backgroundColor}
                color={avatarColors.color}
              />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.studentName}>{student.name}</Text>
              <Text style={styles.studentId}>ID: {student.studentId}</Text>
            </View>
          </View>

          <View style={styles.studentGrid}>
            <View style={styles.gridCell}>
              <Text style={styles.cellLabel}>
                {isAfterSchool ? "Centre Linkage" : "School Linkage"}
              </Text>
              <Text style={styles.unitName}>{unit?.name || "Unassigned"}</Text>
              <Text style={styles.linkSecondary}>{gradeAndPlace}</Text>
              <Text style={styles.linkSecondary}>
                Fellow: {student.fellow?.name || "Unassigned"}
              </Text>
            </View>

            <View style={styles.gridCell}>
              <Text style={styles.cellLabel}>Attendance</Text>
              {hasAttendance ? (
                <View style={{ alignSelf: "stretch", maxWidth: 128 }}>
                  <View style={styles.attendanceTopRow}>
                    <Text style={styles.attendanceLabel}>Attendance</Text>
                    <Text
                      style={[
                        styles.attendanceValue,
                        { color: attendanceColors.color },
                      ]}
                    >
                      {attendanceValue}%
                    </Text>
                  </View>
                  <View style={styles.attendanceTrack}>
                    <View
                      style={[
                        styles.attendanceFill,
                        {
                          width: `${Math.min(
                            100,
                            Math.max(0, attendanceValue ?? 0),
                          )}%`,
                          backgroundColor: attendanceColors.bar,
                        },
                      ]}
                    >
                      {attendanceColors.glow ? (
                        <View style={styles.attendanceGlow} />
                      ) : null}
                    </View>
                  </View>
                  <View
                    style={[
                      styles.statusBadge,
                      { backgroundColor: statusColors.backgroundColor },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusBadgeText,
                        { color: statusColors.color },
                      ]}
                    >
                      {academicStatus}
                    </Text>
                  </View>
                </View>
              ) : (
                <Text style={styles.noDataText}>NO DATA</Text>
              )}
            </View>
          </View>
        </Pressable>

        <View style={styles.progressRow}>
          <TouchableOpacity
            onPress={onToggle}
            activeOpacity={0.7}
            style={styles.expandButton}
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            accessibilityLabel={
              expanded
                ? `Hide learning progress for ${student.name}`
                : `Show learning progress for ${student.name}`
            }
          >
            <MaterialIcons
              name={expanded ? "expand-less" : "expand-more"}
              size={22}
              color={EDU.onSurfaceVariant}
            />
          </TouchableOpacity>
        </View>

        <View style={styles.cardActions}>
          <TouchableOpacity
            onPress={onOpenProfile}
            activeOpacity={0.7}
            style={styles.viewProfileButton}
            accessibilityRole="button"
          >
            <Text style={styles.viewProfileText}>View Profile</Text>
          </TouchableOpacity>
        </View>
      </View>

      {expanded ? (
        <View style={styles.expandedPanel}>
          <Text style={styles.expandedHeading}>
            Learning Progress · {student.name}
          </Text>
          <StudentLearningProgressCell
            summary={student.assessmentSummary}
            onView={onViewGrowth}
          />
        </View>
      ) : null}
    </>
  );
}

function DirectoryPagination({
  currentPage,
  totalItems,
  itemsPerPage,
  onPageChange,
}: {
  currentPage: number;
  totalItems: number;
  itemsPerPage: number;
  onPageChange: (page: number) => void;
}) {
  const [jumpTo, setJumpTo] = useState("");
  const safeTotal = Math.max(0, Number(totalItems) || 0);
  const totalPages = Math.max(1, Math.ceil(safeTotal / itemsPerPage));
  const safePage = Math.min(Math.max(1, Number(currentPage) || 1), totalPages);
  const startEntry = safeTotal === 0 ? 0 : (safePage - 1) * itemsPerPage + 1;
  const endEntry = Math.min(safePage * itemsPerPage, safeTotal);
  const hasPagination = totalPages > 1;

  useEffect(() => {
    const rawPage = Math.max(1, Number(currentPage) || 1);
    if (rawPage > totalPages) onPageChange(totalPages);
  }, [currentPage, totalPages, onPageChange]);

  const goToPage = () => {
    const page = Number(jumpTo);
    if (Number.isFinite(page) && page >= 1 && page <= totalPages) {
      onPageChange(Math.floor(page));
    }
    setJumpTo("");
  };

  return (
    <View style={styles.paginationWrap}>
      <Text style={styles.paginationRange}>
        Showing {startEntry} to {endEntry} of {safeTotal} entries
      </Text>
      {hasPagination ? (
        <View style={styles.paginationControls}>
          <View style={styles.paginationButtons}>
            <TouchableOpacity
              disabled={safePage === 1}
              onPress={() => onPageChange(Math.max(1, safePage - 1))}
              style={[styles.pageNavButton, safePage === 1 && { opacity: 0.5 }]}
              activeOpacity={0.75}
            >
              <Text style={styles.pageNavText}>Prev</Text>
            </TouchableOpacity>
            <Text style={styles.pageIndicator}>
              Page {safePage} of {totalPages}
            </Text>
            <TouchableOpacity
              disabled={safePage === totalPages}
              onPress={() => onPageChange(Math.min(totalPages, safePage + 1))}
              style={[
                styles.pageNavButton,
                safePage === totalPages && { opacity: 0.5 },
              ]}
              activeOpacity={0.75}
            >
              <Text style={styles.pageNavText}>Next</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.jumpGroup}>
            <Text style={styles.jumpLabel}>Go to</Text>
            <TextInput
              value={jumpTo}
              onChangeText={setJumpTo}
              onSubmitEditing={goToPage}
              onBlur={() => {
                if (jumpTo.trim() !== "") goToPage();
              }}
              keyboardType="number-pad"
              returnKeyType="go"
              placeholder="Page"
              placeholderTextColor="rgba(61,73,69,0.6)"
              style={styles.jumpInput}
              accessibilityLabel={`Go to page (1 to ${totalPages})`}
            />
            <TouchableOpacity
              onPress={goToPage}
              style={styles.goButton}
              activeOpacity={0.75}
            >
              <Text style={styles.goButtonText}>Go</Text>
            </TouchableOpacity>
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
    marginBottom: 16,
  },
  backLinkText: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: "700",
    letterSpacing: 1.1,
    textTransform: "uppercase",
    color: EDU.slate500,
  },
  header: { marginBottom: 32, gap: 16 },
  pageTitle: {
    fontSize: 24,
    lineHeight: 29,
    fontWeight: "700",
    letterSpacing: -0.24,
    color: EDU.onSurface,
  },
  pageDescription: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 22,
    color: EDU.onSurfaceVariant,
    maxWidth: 672,
  },
  headerActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  exportButton: {
    minHeight: 32,
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainer,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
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
    minHeight: 32,
    borderRadius: 999,
    backgroundColor: EDU.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    shadowColor: EDU.primary,
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  addButtonText: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: "600",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: "#ffffff",
  },
  bento: { gap: 24, marginBottom: 32 },
  totalCard: {
    borderRadius: 24,
    backgroundColor: EDU.surfaceContainerLowest,
    padding: 24,
    overflow: "hidden",
    ...EDU_SHADOW,
  },
  totalCardContent: { gap: 8 },
  totalLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    letterSpacing: 1.2,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  totalValue: {
    fontSize: 24,
    lineHeight: 26.4,
    fontWeight: "700",
    letterSpacing: -0.24,
    color: EDU.onSurface,
  },
  totalHintRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
  },
  totalHintText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "500",
    color: EDU.primary,
    flexShrink: 1,
  },
  filterCard: {
    borderRadius: 24,
    backgroundColor: EDU.surfaceContainerLowest,
    padding: 16,
    ...EDU_SHADOW,
  },
  searchRow: { position: "relative", justifyContent: "center" },
  searchIcon: { position: "absolute", left: 12, zIndex: 1 },
  searchInput: {
    minHeight: 36,
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainer,
    paddingLeft: 36,
    paddingRight: 16,
    paddingVertical: 8,
    fontSize: 14,
    lineHeight: 20,
    color: EDU.onSurface,
  },
  clearButton: { alignSelf: "flex-start", marginTop: 12, marginBottom: 12 },
  clearButtonText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    color: EDU.primary,
  },
  filterGrid: { rowGap: 12 },
  filterGridDouble: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  filterGridSingle: { flexDirection: "column" },
  filterControlHalf: { width: "48%" },
  filterControlFull: { width: "100%" },
  sessionCaption: {
    marginTop: 12,
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 1.1,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  dataContainer: {
    borderRadius: 24,
    backgroundColor: EDU.surfaceContainerLowest,
    paddingTop: 16,
    paddingBottom: 8,
    overflow: "hidden",
    ...EDU_SHADOW,
  },
  stateBox: { paddingHorizontal: 16, paddingVertical: 16 },
  emptyText: {
    paddingHorizontal: 16,
    paddingVertical: 40,
    textAlign: "center",
    fontSize: 12,
    lineHeight: 18,
    color: EDU.onSurfaceVariant,
  },
  studentCard: {
    width: "100%",
    marginBottom: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: EDU.surfaceContainerHighest,
    borderRadius: 14,
    backgroundColor: EDU.surfaceContainerLowest,
    ...EDU_SHADOW,
  },
  studentTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  avatarWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  studentName: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "700",
    color: EDU.onSurface,
  },
  studentId: {
    marginTop: 2,
    fontSize: 11,
    lineHeight: 15,
    color: EDU.onSurfaceVariant,
  },
  studentGrid: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
    marginTop: 8,
  },
  gridCell: { flex: 1, minWidth: 0 },
  cellLabel: {
    fontSize: 9,
    lineHeight: 12,
    fontWeight: "700",
    letterSpacing: 0.45,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
    marginBottom: 1,
  },
  unitName: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "500",
    color: EDU.onSurface,
  },
  linkSecondary: {
    marginTop: 2,
    fontSize: 11,
    lineHeight: 15,
    color: EDU.onSurfaceVariant,
  },
  attendanceTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 4,
  },
  attendanceLabel: { fontSize: 12, lineHeight: 16, fontWeight: "500", color: EDU.onSurface },
  attendanceValue: { fontSize: 12, lineHeight: 16, fontWeight: "500" },
  attendanceTrack: {
    marginTop: 6,
    width: "100%",
    height: 6,
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainerHighest,
    overflow: "hidden",
  },
  attendanceFill: {
    height: "100%",
    borderRadius: 999,
    position: "relative",
  },
  attendanceGlow: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    width: 8,
    borderRadius: 4,
    backgroundColor: "rgba(255,255,255,0.3)",
  },
  statusBadge: {
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 10,
  },
  statusBadgeText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  noDataText: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  expandedPanel: {
    marginBottom: 12,
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: EDU.surfaceContainerLow,
    backgroundColor: "rgba(243,244,245,0.4)",
  },
  expandedHeading: {
    marginBottom: 8,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 1.1,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
  },
  cardActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    marginTop: 2,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: EDU.surfaceContainerHighest,
  },
  expandButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  viewProfileButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  viewProfileText: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    color: EDU.primary,
  },
  paginationWrap: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: EDU.surfaceContainerLow,
  },
  paginationRange: {
    textAlign: "center",
    fontSize: 12,
    lineHeight: 16,
    color: EDU.onSurfaceVariant,
  },
  paginationControls: {
    marginTop: 8,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  paginationButtons: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  pageNavButton: {
    height: 28,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  pageNavText: {
    fontSize: 12,
    fontWeight: "600",
    color: EDU.onSurface,
  },
  pageIndicator: {
    fontSize: 12,
    fontWeight: "600",
    color: EDU.onSurfaceVariant,
    paddingHorizontal: 4,
  },
  jumpGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  jumpLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: EDU.onSurfaceVariant,
  },
  jumpInput: {
    width: 96,
    height: 32,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    paddingHorizontal: 8,
    paddingVertical: 0,
    textAlign: "center",
    fontSize: 12,
    fontWeight: "600",
    color: EDU.onSurface,
  },
  goButton: {
    height: 32,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  goButtonText: {
    fontSize: 12,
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
