import { MaterialIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { WebView } from "react-native-webview";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Pagination } from "@/components/ui/Pagination";
import { PhotoLightbox } from "@/components/ui/PhotoLightbox";
import { ErrorNotice, LoadingState, StackScreen } from "@/components/ui/kit";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import { useAuth } from "@/lib/useAuth";
import { usePagination } from "@/lib/usePagination";
import { getSafeMapEmbedUrl } from "@/lib/mapUrl";
import { resolveMediaUrl } from "@/lib/media";
import {
  deriveAcademicStatus,
  getAcademicStatusColors,
} from "@/lib/education/academicStatus";
import {
  buildInstitutionPayload,
  INSTITUTION_CONFIG,
  type InstitutionKind,
  type InstitutionRecord,
} from "@/lib/education/institutions";
import { ASSIGNMENT_ROLES, formatRoleLabel, normalizeRoleCode, type RoleLike } from "@/lib/roles";
import { EDU, EDU_SHADOW, EDU_SHADOW_LG } from "../educationTheme";
import { InstitutionFormModal } from "../InstitutionFormModal";
import {
  InstitutionAttendanceModal,
  type AttendanceStudent,
} from "./InstitutionAttendanceModal";
import {
  InstitutionManageModal,
  type ManageMode,
} from "./InstitutionManageModal";
import {
  InstitutionStudentDataPanel,
  type StudentDataPanelHandle,
} from "./InstitutionStudentDataPanel";

interface DetailStudent extends AttendanceStudent {
  status?: string | null;
}

interface DetailFellowAssignment {
  id?: string;
  fellowId: string;
  fellow?: {
    id?: string;
    name?: string | null;
    email?: string | null;
  } | null;
}

interface DetailProgramAssignment {
  id?: string;
  programId: string;
  program?: {
    id?: string;
    title?: string | null;
    description?: string | null;
    status?: string | null;
  } | null;
}

interface DetailManagerAssignment {
  id?: string;
  userId: string;
  user?: {
    id?: string;
    name?: string | null;
    email?: string | null;
    role?: RoleLike | null;
  } | null;
}

interface InstitutionDetailRecord extends InstitutionRecord {
  students?: DetailStudent[];
  fellows?: DetailFellowAssignment[];
  programs?: DetailProgramAssignment[];
  programManagers?: DetailManagerAssignment[];
  totalEnrolled?: number;
  genderRatio?: { male?: number; female?: number; other?: number };
}

interface CalendarDay {
  date: string;
  present: number;
  total: number;
  percentage: number;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

function dateKey(year: number, month: number, day: number) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function todayKey() {
  const now = new Date();
  return dateKey(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

type ToastTone = "success" | "error" | "info";
type DetailModal =
  | null
  | "edit"
  | "students"
  | "fellows"
  | "programs"
  | "attendance"
  | "managers";

type RelationKind = "student" | "program" | "fellow" | "manager";

/**
 * Web-parity profile hub for both Partner Schools and After School Centres.
 * Mirrors aman_foundation/src/app/education/{schools,after-school-centres}/[id]/page.js.
 */
export default function InstitutionDetailView({ kind }: { kind: InstitutionKind }) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { width: screenWidth } = useWindowDimensions();
  const { user, can } = useAuth();
  const config = INSTITUTION_CONFIG[kind];
  const isSchool = kind === "school";
  const base = `${config.endpoint}/${id}`;

  const [record, setRecord] = useState<InstitutionDetailRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [modal, setModal] = useState<DetailModal>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const [removeTarget, setRemoveTarget] = useState<{
    kind: RelationKind;
    id: string;
  } | null>(null);

  const [attendanceOpen, setAttendanceOpen] = useState(false);
  const [attendanceDate, setAttendanceDate] = useState("");

  const [currentMonth, setCurrentMonth] = useState(() => new Date().getMonth() + 1);
  const [currentYear, setCurrentYear] = useState(() => new Date().getFullYear());
  const [calendarData, setCalendarData] = useState<Record<string, CalendarDay>>({});

  const [toast, setToast] = useState<{ message: string; tone: ToastTone } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const studentDataRef = useRef<StudentDataPanelHandle>(null);
  const recordRequestRef = useRef(0);
  const calendarRequestRef = useRef(0);
  const recordIdRef = useRef<string | null>(null);
  recordIdRef.current = record?.id || null;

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

  const loadRecord = useCallback(
    async (silent = false) => {
      if (!id) return;
      const requestId = recordRequestRef.current + 1;
      recordRequestRef.current = requestId;
      if (!silent) setLoading(true);
      setError(null);
      try {
        const response = await api.get<{
          success: boolean;
          data?: InstitutionDetailRecord;
        }>(base);
        if (recordRequestRef.current !== requestId) return;
        setRecord(response.data || null);
      } catch (err) {
        if (recordRequestRef.current !== requestId) return;
        setError(
          errorMessage(
            err,
            `Could not load ${isSchool ? "school" : "centre"}.`,
          ),
        );
      } finally {
        if (recordRequestRef.current === requestId) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [base, id, isSchool],
  );

  const loadCalendarData = useCallback(async () => {
    if (!id) return;
    const requestId = calendarRequestRef.current + 1;
    calendarRequestRef.current = requestId;
    try {
      const json = await api.get<{ success: boolean; data?: CalendarDay[] }>(
        `${base}/attendance?month=${currentMonth}&year=${currentYear}`,
      );
      if (calendarRequestRef.current !== requestId || !json.success) return;
      const map: Record<string, CalendarDay> = {};
      (json.data || []).forEach((day) => {
        map[day.date] = day;
      });
      setCalendarData(map);
    } catch {
      // The calendar is an enrichment; keep the page usable if it fails.
    }
  }, [base, currentMonth, currentYear, id]);

  const loadCalendarRef = useRef(loadCalendarData);
  loadCalendarRef.current = loadCalendarData;

  useFocusEffect(
    useCallback(() => {
      void loadRecord(false);
      if (recordIdRef.current) void loadCalendarRef.current();
    }, [loadRecord]),
  );

  useEffect(() => {
    if (!record?.id) return;
    void loadCalendarData();
  }, [loadCalendarData, record?.id]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadRecord(true);
    await loadCalendarData();
    setRefreshing(false);
  }, [loadCalendarData, loadRecord]);

  // Keep selection/UI closed if the route id changes.
  useEffect(() => {
    setModal(null);
    setRemoveTarget(null);
    setShowDelete(false);
    setAttendanceOpen(false);
    setCalendarData({});
  }, [id, kind]);

  const enrolledStudents = useMemo(
    () => record?.students || [],
    [record?.students],
  );
  const assignedFellows = useMemo(() => record?.fellows || [], [record?.fellows]);
  const assignedPrograms = useMemo(() => record?.programs || [], [record?.programs]);
  const assignedManagers = useMemo(
    () => record?.programManagers || [],
    [record?.programManagers],
  );
  const assignedManagersRef = useRef(assignedManagers);
  assignedManagersRef.current = assignedManagers;

  const studentPager = usePagination(enrolledStudents, 10);
  const programPager = usePagination(assignedPrograms, 2);

  if (loading && !record) {
    return (
      <StackScreen
        title={isSchool ? "School Profile" : "Centre Profile"}
        onBack={() => router.back()}
      >
        <LoadingState
          label={`Loading ${isSchool ? "school" : "centre"} profile...`}
        />
      </StackScreen>
    );
  }

  if (!record || (error && !record)) {
    return (
      <StackScreen
        title={isSchool ? "School Profile" : "Centre Profile"}
        onBack={() => router.back()}
      >
        <ErrorNotice
          message={error || `${isSchool ? "School" : "After school centre"} not found.`}
          onRetry={() => void loadRecord(false)}
        />
      </StackScreen>
    );
  }

  const roleCode = normalizeRoleCode(user?.roleName);
  const isAdmin = roleCode === "ADMIN";
  const isClassAssistant = roleCode === "CLASS_ASSISTANT";
  const canEdit = can(config.permissionPage, "WRITE");
  const canManageFellows = isAdmin || ASSIGNMENT_ROLES.includes(roleCode);
  const canManageStaff =
    !isClassAssistant &&
    (isAdmin ||
      assignedManagers.some(
        (manager) => (manager.userId || manager.user?.id) === user?.id,
      ));

  const totalEnrolled = record.totalEnrolled ?? enrolledStudents.length;
  const genderRatio = record.genderRatio || {};
  const maleCount = Number(genderRatio.male || 0);
  const femaleCount = Number(genderRatio.female || 0);
  const otherCount = Number(genderRatio.other || 0);
  const malePercent = totalEnrolled > 0 ? Math.round((maleCount / totalEnrolled) * 100) : 0;
  const femalePercent =
    totalEnrolled > 0 ? Math.round((femaleCount / totalEnrolled) * 100) : 0;
  const otherPercent = Math.max(0, 100 - malePercent - femalePercent);
  const totalStrength = Number(record.totalStudents || 0);
  const reachPercent =
    totalStrength > 0 ? Math.round((totalEnrolled / totalStrength) * 100) : null;
  const atRiskCount = enrolledStudents.filter(
    (student) => Number(student.attendance || 0) < 35,
  ).length;

  const safeMapUrl = getSafeMapEmbedUrl(record.mapUrl);
  const heroImageUri = resolveMediaUrl(record.img);

  const studentIds = new Set(enrolledStudents.map((student) => student.id));
  const fellowIds = new Set(
    assignedFellows.map((entry) => entry.fellowId || entry.fellow?.id || ""),
  );
  const programIds = new Set(
    assignedPrograms.map((entry) => entry.programId || entry.program?.id || ""),
  );
  const managerIds = new Set(
    assignedManagers.map((entry) => entry.userId || entry.user?.id || ""),
  );

  const locationWord = isSchool ? "school" : "centre";
  const label = isSchool ? "School" : "Centre";

  const openModal = (next: DetailModal, clearSearch = false) => {
    void clearSearch;
    setEditError(null);
    setModal(next);
  };

  const handleEditSave = async (form: Parameters<typeof buildInstitutionPayload>[1]) => {
    setEditSaving(true);
    setEditError(null);
    try {
      await api.patch(base, buildInstitutionPayload(kind, form));
      setModal(null);
      await loadRecord(true);
      notify("Profile saved", "success");
    } catch (err) {
      setEditError(errorMessage(err, "Failed to save"));
    } finally {
      setEditSaving(false);
    }
  };

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await api.del(base);
      notify(
        isSchool
          ? "School deleted successfully"
          : "After school centre deleted successfully",
        "success",
      );
      router.replace(
        (isSchool ? "/education_schools_module" : "/after-school-centres") as never,
      );
    } catch (err) {
      notify(
        errorMessage(err, `Failed to delete ${locationWord}.`),
        "error",
      );
      setDeleting(false);
    }
  };

  const handlePhotoUpload = async () => {
    if (!isSchool || uploadingPhoto) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      notify("Library access is needed to upload a photo.", "error");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (result.canceled || !result.assets?.length) return;
    const asset = result.assets[0];
    setUploadingPhoto(true);
    try {
      const body = new FormData();
      body.append("photo", {
        uri: asset.uri,
        name: asset.fileName || `school-${Date.now()}.jpg`,
        type: asset.mimeType || "image/jpeg",
      } as unknown as Blob);
      await api.upload(`${base}/photo`, body);
      await loadRecord(true);
      notify("School image updated", "success");
    } catch (err) {
      notify(
        errorMessage(err, "Error uploading image"),
        "error",
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const manageToggle = async (mode: ManageMode, targetId: string) => {
    const set =
      mode === "students"
        ? studentIds
        : mode === "fellows"
          ? fellowIds
          : mode === "programs"
            ? programIds
            : managerIds;
    const isAssigned = set.has(targetId);
    const relationConfig = {
      students: {
        path: "/students",
        key: "studentId",
        assign: `Student assigned to ${locationWord}`,
        remove: `Student removed from ${locationWord}`,
      },
      fellows: {
        path: "/fellows",
        key: "fellowId",
        assign: `Fellow assigned to ${locationWord}`,
        remove: `Fellow removed from ${locationWord}`,
      },
      programs: {
        path: "/programs",
        key: "programId",
        assign: `Program added to ${locationWord}`,
        remove: `Program removed from ${locationWord}`,
      },
      managers: {
        path: "/program-managers",
        key: "userId",
        assign: "Staff member assigned",
        remove: "Staff member removed",
      },
    }[mode];

    try {
      if (isAssigned) {
        await api.remove(`${base}${relationConfig.path}`, {
          [relationConfig.key]: targetId,
        });
      } else {
        await api.post(`${base}${relationConfig.path}`, {
          [relationConfig.key]: targetId,
        });
      }
      notify(isAssigned ? relationConfig.remove : relationConfig.assign, "success");
      await loadRecord(true);
    } catch (err) {
      notify(
        errorMessage(
          err,
          isAssigned ? "Failed to remove" : "Failed to assign",
        ),
        "error",
      );
    }
  };

  const confirmRelationLabel = removeTarget
    ? removeTarget.kind === "student"
      ? {
          title: "Remove Student",
          message: `Remove this student from the ${locationWord}?`,
        }
      : removeTarget.kind === "program"
        ? {
            title: "Remove Program",
            message: `Remove this program from the ${locationWord}?`,
          }
        : removeTarget.kind === "fellow"
          ? {
              title: "Remove Fellow",
              message: `Remove this fellow from the ${locationWord}?`,
            }
          : {
              title: "Remove Staff Member",
              message: `Remove this staff member from the ${locationWord}?`,
            }
    : { title: "", message: "" };

  const handleConfirmedRelationRemove = async () => {
    if (!removeTarget) return;
    const target = removeTarget;
    setRemoveTarget(null);
    const mode: ManageMode =
      target.kind === "student"
        ? "students"
        : target.kind === "program"
          ? "programs"
          : target.kind === "fellow"
            ? "fellows"
            : "managers";
    await manageToggle(mode, target.id);
  };

  const openAttendance = (date: string) => {
    setAttendanceDate(date);
    setAttendanceOpen(true);
  };

  const calendarCellWidth = Math.min(
    64,
    Math.max(32, Math.floor((screenWidth - 32 - 40 - 24) / 7)),
  );
  const firstWeekday = new Date(currentYear, currentMonth - 1, 1).getDay();
  const daysInMonth = new Date(currentYear, currentMonth, 0).getDate();
  const todayString = todayKey();

  const now = new Date();
  const isFutureMonth =
    currentYear > now.getFullYear() ||
    (currentYear === now.getFullYear() && currentMonth > now.getMonth() + 1);
  let mtdAverage: number | null = null;
  if (!isFutureMonth) {
    const isCurrentMonth =
      currentYear === now.getFullYear() && currentMonth === now.getMonth() + 1;
    const lastDay = isCurrentMonth
      ? now.getDate()
      : new Date(currentYear, currentMonth, 0).getDate();
    let presentTotal = 0;
    let studentTotal = 0;
    for (let day = 1; day <= lastDay; day += 1) {
      const entry = calendarData[dateKey(currentYear, currentMonth, day)];
      if (entry) {
        presentTotal += entry.present || 0;
        studentTotal += entry.total || 0;
      }
    }
    mtdAverage = studentTotal > 0 ? Math.round((presentTotal / studentTotal) * 100) : 0;
  }

  const infoFields: {
    label: string;
    value: string;
    email?: string;
    fullWidth?: boolean;
    singleLine?: boolean;
  }[] = [
    {
      label: isSchool ? "Principal" : "Coordinator",
      value: isSchool
        ? record.principalName || "—"
        : record.coordinatorName || record.principalName || "—",
    },
    ...(isSchool
      ? [{ label: "UDISE Code", value: record.udiseCode || "—" }]
      : []),
    { label: "Phone", value: record.phone || "—" },
    {
      label: "Total Students",
      value:
        record.totalStudents !== null && record.totalStudents !== undefined
          ? String(record.totalStudents)
          : "—",
    },
    {
      label: "Teachers",
      value:
        record.totalTeachers !== null && record.totalTeachers !== undefined
          ? String(record.totalTeachers)
          : "—",
    },
  ];

  const addressText = isSchool
    ? [record.address, record.district, record.state, record.pincode]
        .filter(Boolean)
        .join(", ")
    : record.address || "";

  // Email and address sit at the bottom, each on its own full-width line.
  infoFields.push({
    label: "Email",
    value: record.email || "—",
    email: record.email || undefined,
    fullWidth: true,
    singleLine: true,
  });
  if (addressText) {
    infoFields.push({
      label: "Address",
      value: addressText,
      fullWidth: true,
    });
  }

  return (
    <>
      <StackScreen
        title={`${label} Profile`}
        subtitle={record.name}
        onBack={() => router.back()}
        refreshing={refreshing}
        onRefresh={() => void handleRefresh()}
        overlay={
          toast ? (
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
          ) : null
        }
      >
        <TouchableOpacity
          style={styles.backLink}
          onPress={() =>
            router.push(
              (isSchool ? "/education_schools_module" : "/after-school-centres") as never,
            )
          }
          activeOpacity={0.7}
        >
          <MaterialIcons name="arrow-back" size={16} color={EDU.slate500} />
          <Text style={styles.backLinkText}>
            Back to {isSchool ? "Schools" : "After School Centres"} Directory
          </Text>
        </TouchableOpacity>

        {error ? <ErrorNotice message={error} onRetry={() => void loadRecord()} /> : null}

        {/* Hero Header */}
        <View style={styles.hero}>
          <View style={styles.heroBlob} pointerEvents="none" />
          <View style={styles.heroTop}>
            <View style={styles.heroIdentity}>
              <View>
                {heroImageUri ? (
                  <TouchableOpacity
                    activeOpacity={isSchool ? 0.8 : 1}
                    disabled={!isSchool}
                    onPress={() => setLightboxOpen(true)}
                    style={styles.heroImageWrap}
                  >
                    <Image
                      source={{ uri: heroImageUri }}
                      style={styles.heroImage}
                      resizeMode="cover"
                      accessibilityLabel={isSchool ? "School" : "After School Centre"}
                    />
                  </TouchableOpacity>
                ) : (
                  <View style={styles.heroInitialTile}>
                    <Text style={styles.heroInitial}>
                      {(record.name || "?").charAt(0)}
                    </Text>
                  </View>
                )}
                {isSchool && canEdit ? (
                  <TouchableOpacity
                    activeOpacity={0.8}
                    disabled={uploadingPhoto}
                    onPress={() => void handlePhotoUpload()}
                    style={styles.cameraButton}
                    accessibilityLabel={record.img ? "Replace image" : "Upload image"}
                  >
                    {uploadingPhoto ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <MaterialIcons name="photo-camera" size={18} color="#ffffff" />
                    )}
                  </TouchableOpacity>
                ) : null}
              </View>

              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.heroTitle}>{record.name}</Text>
                <View style={styles.heroLocationRow}>
                  <MaterialIcons
                    name="location-on"
                    size={15}
                    color={EDU.primary}
                  />
                  <Text style={styles.heroLocation}>
                    {record.location || "—"} • Regional Impact Partner
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.heroActions}>
              {canEdit ? (
                <TouchableOpacity
                  activeOpacity={0.78}
                  onPress={() => openModal("edit")}
                  style={styles.editButton}
                >
                  <MaterialIcons name="edit" size={17} color={EDU.onSurface} />
                  <Text style={styles.editButtonText}>Edit Profile</Text>
                </TouchableOpacity>
              ) : null}
              {isAdmin ? (
                <TouchableOpacity
                  activeOpacity={0.78}
                  disabled={deleting}
                  onPress={() => setShowDelete(true)}
                  style={[styles.deleteButton, deleting && { opacity: 0.5 }]}
                >
                  <MaterialIcons
                    name="delete"
                    size={17}
                    color={EDU.onErrorContainer}
                  />
                  <Text style={styles.deleteButtonText}>
                    Delete {label}
                  </Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                activeOpacity={0.82}
                onPress={() => void studentDataRef.current?.exportLevels()}
                style={styles.exportButtonWrap}
              >
                <LinearGradient
                  colors={[EDU.primary, EDU.primaryContainer]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.exportButton}
                >
                  <MaterialIcons name="download" size={17} color="#ffffff" />
                  <Text style={styles.exportButtonText}>Export Report</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.heroInfoGrid}>
            {infoFields.map((field) => (
              <View
                key={field.label}
                style={[
                  styles.heroInfoItem,
                  field.fullWidth && styles.heroInfoItemFull,
                ]}
              >
                <Text style={styles.heroInfoLabel}>{field.label}</Text>
                {field.email ? (
                  <TouchableOpacity
                    onPress={() => {
                      void Linking.openURL(`mailto:${field.email}`).catch(() => undefined);
                    }}
                  >
                    <Text
                      style={[styles.heroInfoValue, { color: EDU.primary }]}
                      numberOfLines={field.singleLine ? 1 : undefined}
                      ellipsizeMode={field.singleLine ? "tail" : undefined}
                    >
                      {field.value}
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <Text
                    style={styles.heroInfoValue}
                    numberOfLines={field.singleLine ? 1 : undefined}
                    ellipsizeMode={field.singleLine ? "tail" : undefined}
                  >
                    {field.value}
                  </Text>
                )}
              </View>
            ))}
          </View>
        </View>

        {/* Map */}
        {safeMapUrl ? (
          <View style={styles.mapCard}>
            <View style={styles.mapWrap}>
              <WebView
                source={{ uri: safeMapUrl }}
                style={styles.map}
                originWhitelist={["*"]}
                nestedScrollEnabled
                startInLoadingState
                renderLoading={() => (
                  <View style={styles.mapLoading}>
                    <ActivityIndicator color={EDU.primary} />
                  </View>
                )}
              />
            </View>
          </View>
        ) : null}

        {/* Active Programs */}
        <View style={styles.card}>
          <View style={styles.cardHeaderColumn}>
            <View style={styles.sectionTitleRow}>
              <MaterialIcons name="campaign" size={20} color={EDU.primary} />
              <Text style={styles.sectionTitle}>Active Program Participation</Text>
            </View>
            {canEdit ? (
              <TouchableOpacity
                onPress={() => openModal("programs", true)}
                style={styles.softPill}
              >
                <MaterialIcons name="add" size={15} color={EDU.primary} />
                <Text style={styles.softPillText}>Manage Programs</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {assignedPrograms.length === 0 ? (
            <Text style={styles.emptyCardText}>
              No programs linked. Click &quot;Manage Programs&quot; to add one.
            </Text>
          ) : (
            <>
              {programPager.pageItems.map((entry) => {
                const program = entry.program || {};
                const programId = entry.programId || program.id || entry.id || "";
                const programStatus = program.status || "—";
                return (
                  <View key={entry.id || programId} style={styles.programItem}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.programTitle}>
                        {program.title || "Untitled program"}
                      </Text>
                      {program.description ? (
                        <Text style={styles.programDescription}>
                          {program.description}
                        </Text>
                      ) : null}
                    </View>
                    <View style={styles.programActions}>
                      <View
                        style={[
                          styles.programStatusBadge,
                          programStatus === "Active"
                            ? { backgroundColor: EDU.primaryFixed }
                            : { backgroundColor: EDU.surfaceContainer },
                        ]}
                      >
                        <Text
                          style={[
                            styles.programStatusText,
                            {
                              color:
                                programStatus === "Active"
                                  ? EDU.onPrimaryFixed
                                  : EDU.onSurfaceVariant,
                            },
                          ]}
                        >
                          {programStatus}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() =>
                          router.push(`/pta-program/${programId}` as never)
                        }
                      >
                        <Text style={styles.programViewLink}>View</Text>
                      </TouchableOpacity>
                      {canEdit ? (
                        <TouchableOpacity
                          onPress={() =>
                            setRemoveTarget({ kind: "program", id: programId })
                          }
                          hitSlop={6}
                        >
                          <MaterialIcons
                            name="remove-circle-outline"
                            size={18}
                            color={EDU.error}
                          />
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  </View>
                );
              })}
              {assignedPrograms.length > 2 ? (
                <View style={styles.compactPager}>
                  <Pagination
                    compact
                    currentPage={programPager.currentPage}
                    totalItems={programPager.totalItems}
                    perPage={2}
                    onPageChange={programPager.setCurrentPage}
                  />
                </View>
              ) : null}
            </>
          )}
        </View>

        {/* Metrics */}
        <View style={styles.card}>
          <Text style={[styles.sectionTitle, { marginBottom: 10 }]}>
            {isSchool ? "School Metrics" : "Centre Metrics"}
          </Text>
          <View>
            <MetricRow label="Aman Students" value={`${totalEnrolled} Students`} />
            <MetricRow
              label={isSchool ? "School Students" : "Centre Students"}
              value={record.totalStudents !== null && record.totalStudents !== undefined ? String(record.totalStudents) : "—"}
            />
            <MetricRow
              label="Total Teachers"
              value={record.totalTeachers !== null && record.totalTeachers !== undefined ? String(record.totalTeachers) : "—"}
            />
            {reachPercent !== null ? (
              <MetricRow
                label="Aman Reach"
                value={`${reachPercent}%`}
                valueColor={EDU.primary}
              />
            ) : null}
            <MetricRow
              label="Active Fellows"
              value={String(assignedFellows.length)}
              valueColor={EDU.primary}
            />
            <MetricRow
              label="Active Programs"
              value={String(assignedPrograms.length)}
              valueColor={EDU.primary}
            />
            <MetricRow
              label={`At Risk (${atRiskCount})`}
              value={`${atRiskCount} Students`}
              valueColor={EDU.error}
              last
            />
          </View>
        </View>

        {/* Gender Ratio */}
        <View style={styles.card}>
          <Text style={[styles.sectionTitle, { marginBottom: 14 }]}>
            Gender Ratio
          </Text>
          {totalEnrolled === 0 ? (
            <Text style={styles.emptyCardText}>No students enrolled yet.</Text>
          ) : (
            <View style={{ gap: 14 }}>
              <GenderBar
                label="Male"
                count={maleCount}
                percent={malePercent}
                color={EDU.primary}
                labelColor={EDU.primary}
              />
              <GenderBar
                label="Female"
                count={femaleCount}
                percent={femalePercent}
                color={EDU.secondary}
                labelColor={EDU.secondary}
              />
              {otherCount > 0 ? (
                <GenderBar
                  label="Other"
                  count={otherCount}
                  percent={otherPercent}
                  color={EDU.tertiary}
                  labelColor={EDU.tertiary}
                />
              ) : null}
            </View>
          )}
        </View>

        {/* Fellows */}
        <View style={styles.card}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleRow}>
              <MaterialIcons name="people" size={20} color={EDU.primary} />
              <Text style={styles.sectionTitle}>
                Fellows ({assignedFellows.length})
              </Text>
            </View>
            {canManageFellows ? (
              <TouchableOpacity
                onPress={() => openModal("fellows", true)}
                style={styles.squareEditButton}
              >
                <MaterialIcons name="edit" size={16} color={EDU.primary} />
              </TouchableOpacity>
            ) : null}
          </View>
          {assignedFellows.length === 0 ? (
            <Text style={styles.emptyCardText}>No fellows assigned yet.</Text>
          ) : (
            assignedFellows.map((entry) => {
              const fellow = entry.fellow || {};
              const fellowId = entry.fellowId || fellow.id || "";
              return (
                <View key={entry.id || fellowId} style={styles.personRow}>
                  <View style={styles.personLeft}>
                    <View style={styles.fellowAvatar}>
                      <Text style={styles.fellowAvatarText}>
                        {(fellow.name || "?").charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <TouchableOpacity
                        onPress={() =>
                          fellowId && router.push(`/fellow/${fellowId}` as never)
                        }
                      >
                        <Text style={styles.fellowName}>
                          {fellow.name || "—"}
                        </Text>
                      </TouchableOpacity>
                      {fellow.email ? (
                        <Text style={styles.personEmail} numberOfLines={1}>
                          {fellow.email}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                  {canManageFellows ? (
                    <TouchableOpacity
                      onPress={() =>
                        setRemoveTarget({ kind: "fellow", id: fellowId })
                      }
                      hitSlop={6}
                    >
                      <MaterialIcons
                        name="remove-circle-outline"
                        size={18}
                        color={EDU.error}
                      />
                    </TouchableOpacity>
                  ) : null}
                </View>
              );
            })
          )}
        </View>

        {/* Assigned Staff */}
        <View style={styles.card}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleRow}>
              <MaterialIcons
                name="supervisor-account"
                size={20}
                color={EDU.primary}
              />
              <Text style={styles.sectionTitle}>
                Assigned Staff ({assignedManagers.length})
              </Text>
            </View>
            {canManageStaff ? (
              <TouchableOpacity
                onPress={() => openModal("managers", true)}
                style={styles.squareEditButton}
              >
                <MaterialIcons name="edit" size={16} color={EDU.primary} />
              </TouchableOpacity>
            ) : null}
          </View>
          {assignedManagers.length === 0 ? (
            <Text style={styles.emptyCardText}>No staff assigned yet.</Text>
          ) : (
            assignedManagers.map((entry) => {
              const staff = entry.user || {};
              const userId = entry.userId || staff.id || "";
              return (
                <View key={entry.id || userId} style={styles.personRow}>
                  <View style={styles.personLeft}>
                    <View style={styles.staffAvatar}>
                      <Text style={styles.staffAvatarText}>
                        {(staff.name || "?").charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.staffName}>{staff.name || "—"}</Text>
                      {staff.email ? (
                        <Text style={styles.personEmail} numberOfLines={1}>
                          {staff.email}
                        </Text>
                      ) : null}
                      {staff.role?.name ? (
                        <View style={styles.staffRoleBadge}>
                          <Text style={styles.staffRoleBadgeText}>
                            {formatRoleLabel(staff.role)}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                  {canManageStaff ? (
                    <TouchableOpacity
                      onPress={() =>
                        setRemoveTarget({ kind: "manager", id: userId })
                      }
                      hitSlop={6}
                    >
                      <MaterialIcons
                        name="remove-circle-outline"
                        size={18}
                        color={EDU.error}
                      />
                    </TouchableOpacity>
                  ) : null}
                </View>
              );
            })
          )}
        </View>

        {/* Daily Attendance Calendar */}
        <View style={styles.card}>
          <View style={styles.attendanceHeader}>
            <View style={styles.attendanceTitleWrap}>
              <View style={styles.sectionTitleRow}>
                <MaterialIcons
                  name="calendar-month"
                  size={20}
                  color={EDU.primary}
                />
                <Text style={styles.sectionTitle}>Daily Attendance</Text>
              </View>
              {mtdAverage !== null ? (
                <View style={styles.mtdBadge}>
                  <Text style={styles.mtdBadgeText}>MTD Avg: {mtdAverage}%</Text>
                </View>
              ) : null}
            </View>
            <View style={styles.monthNav}>
              <TouchableOpacity
                hitSlop={8}
                onPress={() => {
                  if (currentMonth === 1) {
                    setCurrentMonth(12);
                    setCurrentYear(currentYear - 1);
                  } else {
                    setCurrentMonth(currentMonth - 1);
                  }
                }}
              >
                <MaterialIcons name="chevron-left" size={24} color={EDU.onSurface} />
              </TouchableOpacity>
              <Text style={styles.monthLabel}>
                {MONTH_NAMES[currentMonth - 1]} {currentYear}
              </Text>
              <TouchableOpacity
                hitSlop={8}
                onPress={() => {
                  if (currentMonth === 12) {
                    setCurrentMonth(1);
                    setCurrentYear(currentYear + 1);
                  } else {
                    setCurrentMonth(currentMonth + 1);
                  }
                }}
              >
                <MaterialIcons name="chevron-right" size={24} color={EDU.onSurface} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.calendarGrid}>
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day) => (
              <View
                key={day}
                style={[styles.calendarWeekdayCell, { width: calendarCellWidth }]}
              >
                <Text style={styles.calendarWeekday}>{day}</Text>
              </View>
            ))}
            {Array.from({ length: firstWeekday }).map((_, index) => (
              <View
                key={`blank-${index}`}
                style={{ width: calendarCellWidth, height: calendarCellWidth }}
              />
            ))}
            {Array.from({ length: daysInMonth }).map((_, index) => {
              const dayNum = index + 1;
              const key = dateKey(currentYear, currentMonth, dayNum);
              const dayData = calendarData[key];
              const isToday = key === todayString;
              const dotColor = dayData
                ? dayData.percentage >= 80
                  ? EDU.primary
                  : dayData.percentage >= 50
                    ? EDU.secondary
                    : EDU.error
                : null;
              return (
                <TouchableOpacity
                  key={key}
                  activeOpacity={0.75}
                  onPress={() => openAttendance(key)}
                  style={[
                    styles.calendarDay,
                    {
                      width: calendarCellWidth,
                      height: calendarCellWidth,
                    },
                    dayData ? styles.calendarDayMarked : styles.calendarDayUnmarked,
                    isToday && styles.calendarDayToday,
                  ]}
                >
                  <Text
                    style={[
                      styles.calendarDayText,
                      isToday && { color: EDU.primary },
                    ]}
                  >
                    {dayNum}
                  </Text>
                  {dotColor ? (
                    <View
                      style={[styles.calendarDot, { backgroundColor: dotColor }]}
                    />
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Enrolled Students */}
        <View style={styles.card}>
          <View style={styles.cardHeaderColumn}>
            <View style={styles.sectionTitleRow}>
              <MaterialIcons name="groups" size={20} color={EDU.primary} />
              <Text style={styles.sectionTitle}>
                Enrolled Students ({totalEnrolled})
              </Text>
            </View>
            {canEdit ? (
              <TouchableOpacity
                onPress={() => openModal("students", true)}
                style={styles.softPill}
              >
                <MaterialIcons
                  name="manage-accounts"
                  size={15}
                  color={EDU.primary}
                />
                <Text style={styles.softPillText}>Manage Students</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {enrolledStudents.length === 0 ? (
            <Text style={styles.emptyCardText}>
              No students enrolled. Click &quot;Manage Students&quot; to assign.
            </Text>
          ) : (
            <>
              {studentPager.pageItems.map((student) => {
                const status = deriveAcademicStatus(student.attendance);
                const statusColors = getAcademicStatusColors(status);
                const attendance = Number(student.attendance || 0);
                const risk =
                  attendance < 35 ? "High" : attendance < 60 ? "Med" : "Low";
                const riskColors =
                  risk === "High"
                    ? { backgroundColor: "rgba(186,26,26,0.1)", color: EDU.error }
                    : risk === "Med"
                      ? { backgroundColor: "rgba(234,179,8,0.15)", color: "#ca8a04" }
                      : { backgroundColor: "rgba(0,104,87,0.1)", color: EDU.primary };
                return (
                  <View key={student.id} style={styles.studentCard}>
                    <TouchableOpacity
                      activeOpacity={0.75}
                      onPress={() =>
                        router.push(
                          (isSchool
                            ? `/student/${student.id}`
                            : `/after-school-student/${student.id}`) as never,
                        )
                      }
                    >
                      <Text style={styles.studentNameLink}>{student.name}</Text>
                    </TouchableOpacity>
                    <View style={styles.studentGrid}>
                      <View style={styles.studentCell}>
                        <Text style={styles.dataLabel}>Student ID</Text>
                        <Text style={styles.dataValue}>{student.studentId || "—"}</Text>
                      </View>
                      <View style={styles.studentCell}>
                        <Text style={styles.dataLabel}>Grade</Text>
                        <Text style={styles.dataValue}>{student.grade || "—"}</Text>
                      </View>
                      <View style={styles.studentCell}>
                        <Text style={styles.dataLabel}>Status</Text>
                        <View
                          style={[
                            styles.tableBadge,
                            { backgroundColor: statusColors.backgroundColor },
                          ]}
                        >
                          <Text
                            style={[
                              styles.tableBadgeText,
                              { color: statusColors.color },
                            ]}
                          >
                            {status}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.studentCell}>
                        <Text style={styles.dataLabel}>Risk</Text>
                        <View
                          style={[
                            styles.riskBadge,
                            { backgroundColor: riskColors.backgroundColor },
                          ]}
                        >
                          <Text style={[styles.riskBadgeText, { color: riskColors.color }]}>
                            {risk}
                          </Text>
                        </View>
                      </View>
                    </View>
                    {canEdit ? (
                      <View style={styles.studentActionsRow}>
                        <TouchableOpacity
                          onPress={() =>
                            setRemoveTarget({ kind: "student", id: student.id })
                          }
                        >
                          <Text style={styles.removeStudentText}>Remove</Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </View>
                );
              })}
              <Pagination
                currentPage={studentPager.currentPage}
                totalItems={studentPager.totalItems}
                perPage={10}
                onPageChange={studentPager.setCurrentPage}
              />
            </>
          )}
        </View>

        {/* Student Data */}
        <View style={[styles.card, { marginTop: 8 }]}>
          <InstitutionStudentDataPanel
            ref={studentDataRef}
            kind={kind}
            institutionId={String(record.id || id)}
            institutionName={record.name}
            canEditNotes={canEdit}
            onNotify={notify}
          />
        </View>
      </StackScreen>

      <InstitutionFormModal
        visible={modal === "edit"}
        kind={kind}
        mode="edit"
        initial={record}
        saving={editSaving}
        serverError={editError}
        enrolledCount={totalEnrolled}
        onClose={() => {
          if (editSaving) return;
          setModal(null);
          setEditError(null);
        }}
        onSubmit={handleEditSave}
      />

      <InstitutionManageModal
        visible={
          modal === "students" ||
          modal === "fellows" ||
          modal === "programs" ||
          modal === "managers"
        }
        mode={
          modal === "fellows"
            ? "fellows"
            : modal === "programs"
              ? "programs"
              : modal === "managers"
                ? "managers"
                : "students"
        }
        kind={kind}
        assignedIds={
          modal === "fellows"
            ? [...fellowIds]
            : modal === "programs"
              ? [...programIds]
              : modal === "managers"
                ? [...managerIds]
                : [...studentIds]
        }
        currentUserId={user?.id}
        onClose={() => setModal(null)}
        onToggle={(targetId) => {
          const activeMode: ManageMode =
            modal === "fellows"
              ? "fellows"
              : modal === "programs"
                ? "programs"
                : modal === "managers"
                  ? "managers"
                  : "students";
          return manageToggle(activeMode, targetId);
        }}
      />

      <InstitutionAttendanceModal
        visible={attendanceOpen}
        kind={kind}
        institutionId={String(record.id || id)}
        students={enrolledStudents}
        canEdit={canEdit}
        initialDate={attendanceDate}
        onClose={() => setAttendanceOpen(false)}
        onSaved={async (wasEditing) => {
          await loadRecord(true);
          await loadCalendarData();
          notify(
            wasEditing
              ? "Attendance updated successfully!"
              : "Attendance marked successfully!",
            "success",
          );
        }}
      />

      <ConfirmDialog
        visible={showDelete}
        title={isSchool ? "Delete School" : "Delete After School Centre"}
        message={`Are you sure you want to permanently delete ${record.name}? Students and fellows will be unassigned from this ${locationWord}. This cannot be undone.`}
        confirmText="Delete"
        onClose={() => setShowDelete(false)}
        onConfirm={() => void handleDelete()}
      />

      <ConfirmDialog
        visible={Boolean(removeTarget)}
        title={confirmRelationLabel.title}
        message={confirmRelationLabel.message}
        confirmText="Remove"
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => void handleConfirmedRelationRemove()}
      />

      <PhotoLightbox
        visible={lightboxOpen}
        src={heroImageUri}
        alt="School photo"
        onClose={() => setLightboxOpen(false)}
      />
    </>
  );
}

function MetricRow({
  label,
  value,
  valueColor = EDU.onSurface,
  last,
}: {
  label: string;
  value: string;
  valueColor?: string;
  last?: boolean;
}) {
  return (
    <View style={[styles.metricRow, last && { borderBottomWidth: 0 }]}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={[styles.metricValue, { color: valueColor }]}>{value}</Text>
    </View>
  );
}

function GenderBar({
  label,
  count,
  percent,
  color,
  labelColor,
}: {
  label: string;
  count: number;
  percent: number;
  color: string;
  labelColor: string;
}) {
  return (
    <View>
      <View style={styles.genderTopRow}>
        <Text style={{ fontSize: 13.5, fontWeight: "500", color: labelColor }}>
          {label}
        </Text>
        <Text style={{ fontSize: 13.5, fontWeight: "500", color: EDU.onSurface }}>
          {count} ({percent}%)
        </Text>
      </View>
      <View style={styles.genderTrack}>
        <View
          style={[
            styles.genderFill,
            { width: `${Math.max(0, Math.min(100, percent))}%`, backgroundColor: color },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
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
  hero: {
    backgroundColor: EDU.surfaceContainerLowest,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: EDU.surfaceContainerLow,
    padding: 20,
    marginBottom: 24,
    overflow: "hidden",
    ...EDU_SHADOW,
  },
  heroBlob: {
    position: "absolute",
    top: -40,
    right: -40,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: "rgba(0,104,87,0.05)",
  },
  heroTop: { gap: 16 },
  heroIdentity: { gap: 16, alignItems: "flex-start" },
  heroImageWrap: {
    width: 96,
    height: 96,
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: 4,
    borderColor: EDU.surface,
    backgroundColor: EDU.surfaceContainer,
  },
  heroImage: { width: "100%", height: "100%" },
  heroInitialTile: {
    width: 96,
    height: 96,
    borderRadius: 12,
    backgroundColor: EDU.primaryContainer,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 4,
    borderColor: EDU.surface,
  },
  heroInitial: {
    fontSize: 36,
    fontWeight: "700",
    color: EDU.onPrimaryContainer,
  },
  cameraButton: {
    position: "absolute",
    right: 4,
    bottom: 4,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: EDU.primary,
    alignItems: "center",
    justifyContent: "center",
    ...EDU_SHADOW_LG,
  },
  heroTitle: {
    fontSize: 24,
    lineHeight: 29,
    fontWeight: "700",
    letterSpacing: -0.24,
    textTransform: "capitalize",
    color: EDU.onSurface,
  },
  heroLocationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 8,
  },
  heroLocation: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "500",
    color: EDU.onSurfaceVariant,
  },
  heroActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
    alignSelf: "flex-end",
  },
  editButton: {
    minHeight: 36,
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainer,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  editButtonText: { fontSize: 13, fontWeight: "500", color: EDU.onSurface },
  deleteButton: {
    minHeight: 36,
    borderRadius: 999,
    backgroundColor: EDU.errorContainer,
    borderWidth: 1,
    borderColor: "rgba(186,26,26,0.2)",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  deleteButtonText: { fontSize: 13, fontWeight: "500", color: EDU.onErrorContainer },
  exportButtonWrap: { borderRadius: 999, overflow: "hidden" },
  exportButton: {
    minHeight: 36,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  exportButtonText: { fontSize: 13, fontWeight: "600", color: "#ffffff" },
  heroInfoGrid: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: EDU.surfaceContainer,
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 12,
    rowGap: 12,
  },
  heroInfoItem: { width: "47%", flexGrow: 1, minWidth: 0 },
  heroInfoItemFull: { width: "100%", flexBasis: "100%", flexGrow: 0 },
  heroInfoLabel: {
    fontSize: 10.5,
    lineHeight: 14,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  heroInfoValue: {
    marginTop: 2,
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: "600",
    color: EDU.onSurface,
  },
  mapCard: {
    backgroundColor: EDU.surfaceContainerLowest,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.1)",
    padding: 8,
    marginBottom: 24,
    ...EDU_SHADOW,
  },
  mapWrap: {
    height: 280,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: EDU.surfaceContainerLow,
  },
  map: { flex: 1, backgroundColor: EDU.surfaceContainerLow },
  mapLoading: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: EDU.surfaceContainerLow,
  },
  card: {
    backgroundColor: EDU.surfaceContainerLowest,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.1)",
    paddingHorizontal: 20,
    paddingVertical: 20,
    marginBottom: 24,
    ...EDU_SHADOW,
  },
  cardHeaderColumn: { gap: 12, marginBottom: 16 },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 16,
  },
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 1,
  },
  sectionTitle: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "600",
    color: EDU.onSurface,
    flexShrink: 1,
  },
  softPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    backgroundColor: "rgba(0,104,87,0.1)",
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  softPillText: { fontSize: 13, fontWeight: "600", color: EDU.primary },
  emptyCardText: {
    paddingVertical: 18,
    textAlign: "center",
    fontSize: 13.5,
    lineHeight: 20,
    color: EDU.onSurfaceVariant,
  },
  programItem: {
    padding: 14,
    borderRadius: 8,
    backgroundColor: EDU.surfaceContainerLow,
    marginBottom: 10,
    gap: 10,
  },
  programTitle: { fontSize: 13.5, fontWeight: "700", color: EDU.onSurface },
  programDescription: {
    marginTop: 2,
    fontSize: 12,
    lineHeight: 17,
    color: EDU.onSurfaceVariant,
  },
  programActions: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-end",
    gap: 12,
  },
  programStatusBadge: {
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  programStatusText: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  programViewLink: { fontSize: 12, fontWeight: "500", color: EDU.primary },
  compactPager: { marginTop: 2 },
  metricRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: EDU.surfaceContainer,
  },
  metricLabel: { flex: 1, fontSize: 13.5, fontWeight: "500", color: EDU.onSurfaceVariant },
  metricValue: { fontSize: 13.5, fontWeight: "700" },
  genderTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  genderTrack: {
    height: 12,
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainerLow,
    overflow: "hidden",
  },
  genderFill: { height: "100%", borderRadius: 999 },
  squareEditButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(0,104,87,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  personRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: EDU.surfaceContainer,
  },
  personLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    minWidth: 0,
  },
  fellowAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: EDU.primaryContainer,
    alignItems: "center",
    justifyContent: "center",
  },
  fellowAvatarText: { fontSize: 12, fontWeight: "700", color: EDU.onPrimaryContainer },
  staffAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: EDU.secondaryContainer,
    alignItems: "center",
    justifyContent: "center",
  },
  staffAvatarText: { fontSize: 12, fontWeight: "700", color: EDU.onSecondaryContainer },
  fellowName: { fontSize: 13.5, fontWeight: "600", color: EDU.primary },
  staffName: { fontSize: 13.5, fontWeight: "600", color: EDU.onSurface },
  personEmail: { marginTop: 1, fontSize: 12, color: EDU.onSurfaceVariant },
  staffRoleBadge: {
    alignSelf: "flex-start",
    marginTop: 4,
    borderRadius: 999,
    backgroundColor: "rgba(0,104,87,0.1)",
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  staffRoleBadgeText: {
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 0.3,
    textTransform: "uppercase",
    color: EDU.primary,
  },
  attendanceHeader: { gap: 12, marginBottom: 14 },
  attendanceTitleWrap: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
  },
  mtdBadge: {
    borderRadius: 999,
    backgroundColor: "rgba(0,104,87,0.1)",
    borderWidth: 1,
    borderColor: "rgba(0,104,87,0.2)",
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  mtdBadgeText: { fontSize: 11.5, fontWeight: "700", color: EDU.primary },
  monthNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    alignSelf: "center",
  },
  monthLabel: {
    fontSize: 13.5,
    fontWeight: "700",
    color: EDU.onSurface,
    minWidth: 132,
    textAlign: "center",
  },
  calendarGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
  },
  calendarWeekdayCell: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 7,
  },
  calendarWeekday: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  calendarDay: {
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  calendarDayMarked: {
    borderColor: "rgba(0,104,87,0.3)",
    backgroundColor: EDU.surfaceContainerLowest,
  },
  calendarDayUnmarked: {
    borderColor: "rgba(188,202,196,0.3)",
    backgroundColor: "rgba(243,244,245,0.3)",
  },
  calendarDayToday: {
    borderWidth: 2,
    borderColor: EDU.primary,
  },
  calendarDayText: {
    fontSize: 12,
    fontWeight: "600",
    color: EDU.onSurface,
  },
  calendarDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 2,
  },
  studentCard: {
    borderWidth: 1,
    borderColor: EDU.surfaceContainerHighest,
    borderRadius: 14,
    backgroundColor: EDU.surfaceContainerLowest,
    paddingHorizontal: 14,
    paddingVertical: 13,
    marginBottom: 12,
    ...EDU_SHADOW,
  },
  studentNameLink: {
    fontSize: 14,
    fontWeight: "700",
    color: EDU.primary,
  },
  studentGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 14,
    rowGap: 8,
    marginTop: 8,
  },
  studentCell: { width: "47%" },
  dataLabel: {
    fontSize: 9,
    lineHeight: 12,
    fontWeight: "700",
    letterSpacing: 0.45,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
    marginBottom: 2,
  },
  dataValue: { fontSize: 13, color: EDU.onSurface },
  tableBadge: {
    alignSelf: "flex-start",
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  tableBadgeText: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  riskBadge: {
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  riskBadgeText: { fontSize: 11, fontWeight: "700" },
  studentActionsRow: {
    marginTop: 9,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: EDU.surfaceContainerHighest,
    alignItems: "flex-end",
  },
  removeStudentText: { fontSize: 12, fontWeight: "600", color: EDU.error },
  toastWrap: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 32,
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
    shadowColor: "#000000",
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  toastText: { flexShrink: 1, color: "#ffffff", fontSize: 12.5, fontWeight: "600" },
});
