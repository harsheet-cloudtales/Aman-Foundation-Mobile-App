import { api } from "@/lib/api";
import { resolveMediaUrl } from "@/lib/media";
import type { AttendanceLogLike } from "@/lib/attendance";
import {
  SHIFT_END_LABEL,
  SHIFT_LABEL,
  SHIFT_START_LABEL,
  computeAttendanceMetrics,
} from "@/lib/attendance";
import {
  getBestPosition,
  hasAccuracy,
  isPreciseAccuracy,
  type AttendancePosition,
} from "@/lib/geolocation";
import {
  TASK_TIME_SLOTS,
  TASK_TIME_SLOT_COLORS,
  TASK_TIME_SLOT_LABELS,
  defaultTaskTimeSlot,
  isTaskCarriedForward,
  isTaskForDate,
  normalizeTaskTimeSlot,
  type TaskTimeSlot,
} from "@/lib/tasks";
import {
  formatDisplayDate,
  formatISTTime,
  getISTDateKey,
} from "@/lib/time";
import { useAuth } from "@/lib/useAuth";
import { MaterialIcons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AttendanceLocation } from "./AttendanceLocation";
import { AttendanceTimer } from "./AttendanceTimer";

export interface AttendanceLog extends AttendanceLogLike {
  id: string;
  userId?: string;
  logdate: string;
  checkInLat?: number | null;
  checkInLng?: number | null;
  checkInAccuracy?: number | null;
  checkOutLat?: number | null;
  checkOutLng?: number | null;
  checkOutAccuracy?: number | null;
  checkInSelfie?: string | null;
  checkOutSelfie?: string | null;
  lessonPlanText?: string | null;
  lessonPlanFiles?: string[] | null;
  isTeachingDay?: boolean | null;
}

interface DailyTask {
  id: string;
  title: string;
  description?: string | null;
  status: string;
  priority?: string | null;
  plannedDate?: string | null;
  deadline?: string | null;
  timeSlot?: string | null;
  isPlanned?: boolean;
  assignedBy?: string | null;
  comments?: { id: string }[];
}

interface TaskComment {
  id: string;
  text: string;
  createdAt?: string;
  author?: { name?: string | null } | null;
}

interface PickedFile {
  uri: string;
  name: string;
  mimeType?: string | null;
}

interface Holiday {
  name?: string;
}

const TODAY = () => getISTDateKey();

export function AttendanceModal({
  visible,
  onClose,
  onStatusChange,
}: {
  visible: boolean;
  onClose: () => void;
  onStatusChange?: (log: AttendanceLog | null) => void;
}) {
  const { user, can } = useAuth();
  const insets = useSafeAreaInsets();

  const isFellow = user?.roleName === "FELLOW";
  const canWrite = can("self-attendance", "WRITE");
  const canEditLessonPlan = canWrite || (isFellow && can("education", "WRITE"));

  const [currentLog, setCurrentLog] = useState<AttendanceLog | null>(null);
  const [loading, setLoading] = useState(true);
  const [tasks, setTasks] = useState<DailyTask[]>([]);
  const [newTask, setNewTask] = useState("");
  const [newTaskSlot, setNewTaskSlot] = useState<TaskTimeSlot>(() =>
    defaultTaskTimeSlot(),
  );

  const [toast, setToast] = useState("");
  const [checkoutMode, setCheckoutMode] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);

  const [location, setLocation] = useState<AttendancePosition | null>(null);
  const [locationStatus, setLocationStatus] = useState<
    "idle" | "locating" | "precise" | "approximate" | "denied" | "unavailable"
  >("idle");
  const [locationMessage, setLocationMessage] = useState(
    "Location is required to check in or check out.",
  );
  const [holiday, setHoliday] = useState<Holiday | null>(null);

  const [lessonPlanText, setLessonPlanText] = useState("");
  const [lessonPlanFiles, setLessonPlanFiles] = useState<string[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<PickedFile[]>([]);
  const [uploadingLP, setUploadingLP] = useState(false);
  const [isTeachingDay, setIsTeachingDay] = useState(true);
  const [lessonPlanError, setLessonPlanError] = useState("");

  const [commentsTask, setCommentsTask] = useState<DailyTask | null>(null);
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [newComment, setNewComment] = useState("");

  const triggerToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => setToast(""), 3000);
  }, []);

  const loadData = useCallback(async () => {
    if (!user?.id) return;
    try {
      const today = TODAY();

      const logResponse = await api.get<{
        success: boolean;
        data: AttendanceLog[];
      }>("/api/attendance?includeDrafts=1&self=1");

      const log =
        (logResponse.data || []).find(
          (entry) =>
            entry.logdate === today &&
            (!entry.userId || entry.userId === user.id),
        ) || null;

      setCurrentLog(log);
      setLessonPlanText(log?.lessonPlanText || "");
      setLessonPlanFiles(
        Array.isArray(log?.lessonPlanFiles) ? log.lessonPlanFiles : [],
      );
      setIsTeachingDay(log?.isTeachingDay !== false);

      const taskResponse = await api.get<{
        success: boolean;
        data: DailyTask[];
      }>(`/api/tasks?daily=1&date=${today}`);
      if (taskResponse?.success) setTasks(taskResponse.data || []);
    } catch (error) {
      triggerToast(
        error instanceof Error ? error.message : "Error fetching attendance data",
      );
    } finally {
      setLoading(false);
    }
  }, [triggerToast, user?.id]);

  useEffect(() => {
    if (!visible || !user?.id) return;
    setLoading(true);
    void loadData();

    api
      .get<{ success: boolean; data: Holiday | null }>("/api/holidays/today")
      .then((json) => setHoliday(json?.success ? json.data ?? null : null))
      .catch(() => setHoliday(null));
  }, [visible, user?.id, loadData]);

  const acquireLocation = async () => {
    setLocationStatus("locating");
    setLocationMessage("Getting your precise location...");

    const { position, error } = await getBestPosition({
      timeoutMs: 12000,
      desiredAccuracy: 50,
    });

    if (position) {
      setLocation(position);
      if (isPreciseAccuracy(position.accuracy)) {
        setLocationStatus("precise");
        setLocationMessage(
          `Precise location captured (±${Math.round(position.accuracy)} m).`,
        );
      } else {
        setLocationStatus("approximate");
        setLocationMessage(
          `Approximate location (±${Math.round(
            position.accuracy,
          )} m). Tap the action again to use it, or refresh the location.`,
        );
      }
      return position;
    }

    setLocation(null);
    if (error === "denied") {
      setLocationStatus("denied");
      setLocationMessage(
        "Location access is blocked. Enable location/GPS for this app and tap Retry.",
      );
    } else {
      setLocationStatus("unavailable");
      setLocationMessage(
        "Could not get your location. Turn on location/GPS and tap Retry.",
      );
    }
    return null;
  };

  const takeSelfie = async (): Promise<PickedFile | null> => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Camera permission", "Camera access is needed to take a selfie.");
      return null;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      quality: 0.6,
    });
    if (result.canceled || !result.assets?.length) return null;
    const asset = result.assets[0];
    return {
      uri: asset.uri,
      name: asset.fileName || `selfie-${Date.now()}.jpg`,
      mimeType: asset.mimeType || "image/jpeg",
    };
  };

  const uploadSelfie = async (file: PickedFile | null) => {
    if (!file) return null;
    try {
      const formData = new FormData();
      formData.append("file", {
        uri: file.uri,
        name: file.name,
        type: file.mimeType || "image/jpeg",
      } as unknown as Blob);
      const response = await api.upload<{ data?: { url?: string } }>(
        "/api/attendance/selfie",
        formData,
      );
      return response?.data?.url || null;
    } catch (error) {
      console.warn("Selfie upload failed:", error);
      return null;
    }
  };

  const askSelfieThen = (
    action: "check-in" | "check-out",
    position: AttendancePosition,
  ) => {
    Alert.alert(
      action === "check-out" ? "Check-out selfie" : "Check-in selfie",
      "Take a selfie for attendance? You can skip this step.",
      [
        {
          text: "Skip",
          onPress: () =>
            action === "check-out"
              ? void submitCheckOut(null, position)
              : void submitCheckIn(null, position),
        },
        {
          text: "Take selfie",
          onPress: () => {
            void (async () => {
              const file = await takeSelfie();
              if (!file) return;
              if (action === "check-out") await submitCheckOut(file, position);
              else await submitCheckIn(file, position);
            })();
          },
        },
      ],
    );
  };

  const handleCheckIn = async () => {
    const todayKey = TODAY();
    const hasTodayTask = tasks.some((task) => isTaskForDate(task, todayKey));
    if (!hasTodayTask) {
      triggerToast("Add at least one task for today before checking in.");
      return;
    }
    if (isFellow && isTeachingDay && !lessonPlanText.trim()) {
      setLessonPlanError("Lesson plan notes are required on a teaching day.");
      triggerToast("Add lesson plan notes before checking in on a teaching day.");
      return;
    }
    setLessonPlanError("");

    const position =
      location && hasAccuracy(location.accuracy)
        ? location
        : await acquireLocation();
    if (!position) {
      triggerToast("Location is required to check in. Turn on location/GPS and retry.");
      return;
    }

    askSelfieThen("check-in", position);
  };

  const submitCheckIn = async (
    selfie: PickedFile | null,
    position: AttendancePosition,
  ) => {
    setCheckingIn(true);
    try {
      const now = new Date();
      const timeString = formatISTTime(now);
      const dateString = getISTDateKey(now);
      const selfieUrl = await uploadSelfie(selfie);

      const response = await api.post<{ data: AttendanceLog }>(
        "/api/attendance",
        {
          logdate: dateString,
          intimelog: timeString,
          workstatus: `Logged in at ${timeString}`,
          logininfo: `${Platform.OS} ${Platform.Version}`,
          checkInLat: position.lat,
          checkInLng: position.lng,
          checkInAccuracy: position.accuracy,
          checkInSelfie: selfieUrl,
          isTeachingDay: isFellow ? isTeachingDay : null,
          ...(isFellow && isTeachingDay
            ? { lessonPlanText: lessonPlanText.trim() }
            : {}),
        },
      );

      setCurrentLog(response.data);
      onStatusChange?.(response.data);
      triggerToast(
        selfie && !selfieUrl
          ? "Checked in, but the selfie could not be uploaded."
          : "Checked in successfully!",
      );
    } catch (error) {
      triggerToast(error instanceof Error ? error.message : "Check in failed");
    } finally {
      setCheckingIn(false);
    }
  };

  const handleInitiateCheckout = async () => {
    setCheckoutMode(true);
    if (!location || !hasAccuracy(location.accuracy)) {
      await acquireLocation();
    }
  };

  const submitCheckOut = async (
    selfie: PickedFile | null,
    position: AttendancePosition,
  ) => {
    if (!currentLog) return;
    setCheckingOut(true);
    try {
      const selfieUrl = await uploadSelfie(selfie);
      const response = await api.patch<{ data: AttendanceLog }>(
        "/api/attendance",
        {
          id: currentLog.id,
          checkout: true,
          workstatus: "Checked out",
          logoutinfo: `${Platform.OS} ${Platform.Version}`,
          checkOutLat: position.lat,
          checkOutLng: position.lng,
          checkOutAccuracy: position.accuracy,
          checkOutSelfie: selfieUrl,
        },
      );

      setCurrentLog(response.data);
      setCheckoutMode(false);
      onStatusChange?.(response.data);
      triggerToast(
        selfie && !selfieUrl
          ? "Checked out, but the selfie could not be uploaded."
          : "Checked out successfully!",
      );
    } catch (error) {
      triggerToast(error instanceof Error ? error.message : "Check out failed");
    } finally {
      setCheckingOut(false);
    }
  };

  const handleConfirmCheckout = async () => {
    let position = location;
    if (!position || !hasAccuracy(position.accuracy)) {
      position = await acquireLocation();
    }
    if (!position) {
      triggerToast("Location is required to check out.");
      return;
    }
    askSelfieThen("check-out", position);
  };

  const addTask = async () => {
    if (!newTask.trim()) return;
    try {
      const today = TODAY();
      const response = await api.post<{ success: boolean; data: DailyTask }>(
        "/api/tasks",
        {
          title: newTask.trim(),
          plannedDate: today,
          timeSlot: newTaskSlot,
          isPlanned: false,
        },
      );
      if (response.success) {
        setTasks((prev) => [...prev, response.data]);
        setNewTask("");
        setNewTaskSlot(defaultTaskTimeSlot());
      }
    } catch (error) {
      triggerToast(error instanceof Error ? error.message : "Failed to add task");
    }
  };

  const toggleTaskStatus = async (task: DailyTask) => {
    const nextStatus = task.status === "Completed" ? "Pending" : "Completed";
    setTasks((prev) =>
      prev.map((item) =>
        item.id === task.id ? { ...item, status: nextStatus } : item,
      ),
    );
    try {
      await api.patch(`/api/tasks/${task.id}`, { status: nextStatus });
    } catch {
      setTasks((prev) =>
        prev.map((item) =>
          item.id === task.id ? { ...item, status: task.status } : item,
        ),
      );
      triggerToast("Failed to update task");
    }
  };

  const handleTeachingDayChange = async (next: boolean) => {
    if (!canWrite || next === isTeachingDay) return;
    setIsTeachingDay(next);
    if (!next) setLessonPlanError("");
    if (!currentLog) return;
    try {
      const response = await api.patch<{ data: AttendanceLog }>(
        "/api/attendance",
        { id: currentLog.id, isTeachingDay: next },
      );
      setCurrentLog(response.data);
      onStatusChange?.(response.data);
    } catch {
      triggerToast("Failed to update teaching day");
    }
  };

  const pickFiles = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      multiple: true,
      copyToCacheDirectory: true,
    });
    if (result.canceled) return;
    setSelectedFiles((prev) => [
      ...prev,
      ...result.assets.map((asset) => ({
        uri: asset.uri,
        name: asset.name || `file-${Date.now()}`,
        mimeType: asset.mimeType,
      })),
    ]);
  };

  const pickPhotos = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Photo permission", "Library access is needed to attach photos.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      quality: 0.7,
    });
    if (result.canceled) return;
    setSelectedFiles((prev) => [
      ...prev,
      ...result.assets.map((asset) => ({
        uri: asset.uri,
        name: asset.fileName || `photo-${Date.now()}.jpg`,
        mimeType: asset.mimeType || "image/jpeg",
      })),
    ]);
  };

  const saveLessonPlan = async () => {
    if (!lessonPlanText.trim() && selectedFiles.length === 0) return;
    setUploadingLP(true);
    try {
      const formData = new FormData();
      if (currentLog?.id) formData.append("logId", currentLog.id);
      formData.append("logdate", TODAY());
      formData.append("lessonPlanText", lessonPlanText);
      formData.append("isTeachingDay", String(isTeachingDay));
      selectedFiles.forEach((file) => {
        formData.append("files", {
          uri: file.uri,
          name: file.name,
          type: file.mimeType || "application/octet-stream",
        } as unknown as Blob);
      });

      const response = await api.upload<{ data: AttendanceLog }>(
        "/api/attendance/lesson-plan",
        formData,
      );
      setCurrentLog(response.data);
      setLessonPlanText(response.data.lessonPlanText || "");
      setLessonPlanFiles(
        Array.isArray(response.data.lessonPlanFiles)
          ? response.data.lessonPlanFiles
          : [],
      );
      setSelectedFiles([]);
      triggerToast("Lesson plan saved!");
    } catch (error) {
      triggerToast(
        error instanceof Error ? error.message : "Failed to save lesson plan",
      );
    } finally {
      setUploadingLP(false);
    }
  };

  const removeLessonPlanFile = async (index: number) => {
    if (!currentLog) return;
    try {
      const response = await api.del<{ data: AttendanceLog }>(
        `/api/attendance/lesson-plan?logId=${currentLog.id}&fileIndex=${index}`,
      );
      setCurrentLog(response.data);
      setLessonPlanFiles(
        Array.isArray(response.data.lessonPlanFiles)
          ? response.data.lessonPlanFiles
          : [],
      );
    } catch {
      triggerToast("Failed to remove file");
    }
  };

  const openComments = (task: DailyTask) => {
    setCommentsTask(task);
    setComments((task.comments as unknown as TaskComment[]) || []);
    setNewComment("");
  };

  const addComment = async () => {
    if (!commentsTask || !newComment.trim()) return;
    try {
      const response = await api.post<{ success: boolean; data: TaskComment }>(
        `/api/tasks/${commentsTask.id}/comments`,
        { text: newComment.trim() },
      );
      if (response.success) {
        setComments((prev) => [...prev, response.data]);
        setNewComment("");
        void loadData();
      }
    } catch {
      triggerToast("Failed to add comment");
    }
  };

  const isCheckedIn = Boolean(currentLog?.intimelog);
  const isCheckedOut = Boolean(currentLog?.outtimelog);
  const todayKey = TODAY();
  const todayTasks = tasks.filter((task) => isTaskForDate(task, todayKey));
  const completedTasks = tasks.filter((task) => task.status === "Completed").length;
  const pendingTasks = tasks.length - completedTasks;
  const metrics = computeAttendanceMetrics(currentLog);
  const taskGroups = TASK_TIME_SLOTS.map((slot) => ({
    slot,
    tasks: tasks.filter(
      (task) => normalizeTaskTimeSlot(task.timeSlot) === slot,
    ),
  }));

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="fullScreen"
    >
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.workspace}>{workspaceLabel(user?.roleName)}</Text>
            <Text style={styles.title}>
              {checkoutMode ? "Checkout Summary" : "Daily Attendance & Tasks"}
            </Text>
          </View>
          <TouchableOpacity style={styles.closeButton} onPress={onClose}>
            <MaterialIcons name="close" size={22} color="#64748b" />
          </TouchableOpacity>
        </View>

        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color="#1a7a5e" />
          </View>
        ) : checkoutMode ? (
          <ScrollView
            contentContainerStyle={[
              styles.content,
              { paddingBottom: insets.bottom + 30 },
            ]}
          >
            <View style={styles.summaryRow}>
              <SummaryStat label="Total Tasks" value={tasks.length} />
              <SummaryStat label="Completed" value={completedTasks} tone="emerald" />
              <SummaryStat label="Pending" value={pendingTasks} tone="rose" />
            </View>

            <Text style={styles.cardTitle}>{"Today's Tasks Overview"}</Text>
            {tasks.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                checked={task.status === "Completed"}
                onToggle={() => toggleTaskStatus(task)}
                onComments={() => openComments(task)}
              />
            ))}

            <LocationBlock
              location={location}
              status={locationStatus}
              message={locationMessage}
              onRefresh={acquireLocation}
            />

            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={() => setCheckoutMode(false)}
              >
                <Text style={styles.secondaryButtonText}>Back</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.dangerButton, checkingOut && { opacity: 0.6 }]}
                onPress={handleConfirmCheckout}
                disabled={checkingOut || locationStatus === "locating"}
              >
                {checkingOut || locationStatus === "locating" ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : null}
                <Text style={styles.dangerButtonText}>
                  {checkingOut
                    ? "Checking out..."
                    : locationStatus === "locating"
                      ? "Getting location..."
                      : "Confirm Check Out"}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        ) : (
          <ScrollView
            contentContainerStyle={[
              styles.content,
              { paddingBottom: insets.bottom + 30 },
            ]}
          >
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Current Status</Text>

              <InfoRow label="Date" value={formatDisplayDate(new Date())} />
              <InfoRow label="Office Hours" value={SHIFT_LABEL} />
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Location</Text>
                <View style={{ flex: 1, alignItems: "flex-end" }}>
                  <Text style={styles.locationBadge}>
                    {locationStatus === "precise"
                      ? `Precise ±${Math.round(Number(location?.accuracy || 0))} m`
                      : locationStatus === "approximate"
                        ? `Approximate ±${Math.round(Number(location?.accuracy || 0))} m`
                        : locationStatus === "locating"
                          ? "Locating..."
                          : "Required"}
                  </Text>
                </View>
              </View>
              {location && hasAccuracy(location.accuracy) ? (
                <AttendanceLocation
                  lat={location.lat}
                  lng={location.lng}
                  accuracy={location.accuracy}
                />
              ) : null}
              <Text style={styles.locationMessage}>{locationMessage}</Text>
              <TouchableOpacity
                onPress={acquireLocation}
                disabled={locationStatus === "locating"}
              >
                <Text style={styles.linkText}>
                  {locationStatus === "locating" ? "Locating..." : "Refresh location"}
                </Text>
              </TouchableOpacity>

              <InfoRow
                label="Check-in Time"
                value={currentLog?.intimelog || "Not checked in"}
                valueColor="#059669"
              />
              <InfoRow
                label="Check-out Time"
                value={currentLog?.outtimelog || "--:--"}
                valueColor="#e11d48"
              />

              {currentLog?.checkInLat != null && currentLog?.checkInLng != null ? (
                <View style={styles.locationHistory}>
                  <Text style={styles.infoLabel}>Check-in Location</Text>
                  <AttendanceLocation
                    lat={currentLog.checkInLat}
                    lng={currentLog.checkInLng}
                    accuracy={currentLog.checkInAccuracy}
                  />
                </View>
              ) : null}

              {currentLog?.checkOutLat != null && currentLog?.checkOutLng != null ? (
                <View style={styles.locationHistory}>
                  <Text style={styles.infoLabel}>Check-out Location</Text>
                  <AttendanceLocation
                    lat={currentLog.checkOutLat}
                    lng={currentLog.checkOutLng}
                    accuracy={currentLog.checkOutAccuracy}
                  />
                </View>
              ) : null}

              {resolveMediaUrl(currentLog?.checkInSelfie) ? (
                <View style={styles.selfieRow}>
                  <Text style={styles.infoLabel}>Check-in Selfie</Text>
                  <Image
                    source={{ uri: resolveMediaUrl(currentLog?.checkInSelfie)! }}
                    style={styles.selfie}
                  />
                </View>
              ) : null}
              {resolveMediaUrl(currentLog?.checkOutSelfie) ? (
                <View style={styles.selfieRow}>
                  <Text style={styles.infoLabel}>Check-out Selfie</Text>
                  <Image
                    source={{ uri: resolveMediaUrl(currentLog?.checkOutSelfie)! }}
                    style={styles.selfie}
                  />
                </View>
              ) : null}

              {isFellow ? (
                <View style={styles.teachingToggle}>
                  <TouchableOpacity
                    style={[
                      styles.teachingOption,
                      isTeachingDay && styles.teachingOptionActive,
                    ]}
                    onPress={() => handleTeachingDayChange(true)}
                    disabled={!canWrite}
                  >
                    <Text
                      style={[
                        styles.teachingOptionText,
                        isTeachingDay && styles.teachingOptionTextActive,
                      ]}
                    >
                      Teaching Day
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.teachingOption,
                      !isTeachingDay && styles.teachingOptionInactive,
                    ]}
                    onPress={() => handleTeachingDayChange(false)}
                    disabled={!canWrite}
                  >
                    <Text
                      style={[
                        styles.teachingOptionText,
                        !isTeachingDay && styles.teachingOptionTextActive,
                      ]}
                    >
                      Non-teaching
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : null}

              {currentLog ? (
                <View style={{ marginTop: 12 }}>
                  <AttendanceTimer log={currentLog} />
                </View>
              ) : null}

              {isCheckedIn && metrics ? (
                <View style={styles.metricsBox}>
                  <Text style={styles.metricsCaption}>
                    Early/Late In vs {SHIFT_START_LABEL} · Early/Late Out vs{" "}
                    {SHIFT_END_LABEL}
                  </Text>
                  <View style={styles.metricsGrid}>
                    <Metric label="Early In" value={metrics.earlyHours} tone="#b45309" />
                    <Metric label="Late In" value={metrics.lateInHours} tone="#be123c" />
                    <Metric label="Early Out" value={metrics.earlyOutHours} tone="#c2410c" />
                    <Metric label="Late Out" value={metrics.lateHours} tone="#4338ca" />
                    <Metric
                      label="Extra"
                      value={metrics.autoClosed ? "—" : metrics.extraHours}
                      tone="#047857"
                    />
                  </View>
                </View>
              ) : null}

              {holiday?.name ? (
                <View style={styles.holidayBox}>
                  <Text style={styles.holidayText}>
                    Today is a holiday: {holiday.name}
                  </Text>
                </View>
              ) : null}

              {!isCheckedIn ? (
                <>
                  {canWrite && todayTasks.length === 0 ? (
                    <Text style={styles.warning}>
                      Add at least one task for today to enable check-in. Carried-forward
                      tasks do not count.
                    </Text>
                  ) : null}
                  {isFellow && isTeachingDay && !lessonPlanText.trim() ? (
                    <Text style={styles.warning}>
                      Lesson plan notes are required before check-in on a teaching day.
                    </Text>
                  ) : null}
                  <TouchableOpacity
                    style={[
                      styles.successButton,
                      (!canWrite ||
                        checkingIn ||
                        todayTasks.length === 0 ||
                        locationStatus === "locating") && { opacity: 0.5 },
                    ]}
                    onPress={handleCheckIn}
                    disabled={
                      !canWrite ||
                      checkingIn ||
                      todayTasks.length === 0 ||
                      locationStatus === "locating"
                    }
                  >
                    {checkingIn || locationStatus === "locating" ? (
                      <ActivityIndicator color="#fff" size="small" />
                    ) : null}
                    <Text style={styles.successButtonText}>
                      {checkingIn
                        ? "Checking in..."
                        : locationStatus === "locating"
                          ? "Getting location..."
                          : "Check In"}
                    </Text>
                  </TouchableOpacity>
                </>
              ) : !isCheckedOut ? (
                <TouchableOpacity
                  style={[styles.dangerButton, !canWrite && { opacity: 0.5 }]}
                  onPress={handleInitiateCheckout}
                  disabled={!canWrite}
                >
                  <Text style={styles.dangerButtonText}>Initiate Check Out</Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.completedBox}>
                  <Text style={styles.completedText}>
                    Shift Completed ({currentLog?.workhours || "0h 0m"})
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Daily Tasks</Text>

              {canWrite ? (
                <View style={styles.taskComposer}>
                  <TextInput
                    style={styles.taskInput}
                    value={newTask}
                    onChangeText={setNewTask}
                    placeholder="Add a task for today..."
                    placeholderTextColor="#94a3b8"
                    onSubmitEditing={addTask}
                  />
                  <View style={styles.taskComposerRow}>
                    {TASK_TIME_SLOTS.map((slot) => (
                      <TouchableOpacity
                        key={slot}
                        style={[
                          styles.slotChip,
                          newTaskSlot === slot && styles.slotChipActive,
                        ]}
                        onPress={() => setNewTaskSlot(slot)}
                      >
                        <Text
                          style={[
                            styles.slotChipText,
                            newTaskSlot === slot && styles.slotChipTextActive,
                          ]}
                        >
                          {TASK_TIME_SLOT_LABELS[slot]}
                        </Text>
                      </TouchableOpacity>
                    ))}
                    <TouchableOpacity style={styles.addButton} onPress={addTask}>
                      <Text style={styles.addButtonText}>Add</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}

              {taskGroups.map((group) =>
                group.tasks.length > 0 ? (
                  <View key={group.slot} style={{ marginBottom: 10 }}>
                    <View style={styles.taskGroupHeader}>
                      <Text style={styles.taskGroupTitle}>
                        {TASK_TIME_SLOT_LABELS[group.slot]}
                      </Text>
                      <Text
                        style={[
                          styles.taskGroupCount,
                          {
                            backgroundColor:
                              TASK_TIME_SLOT_COLORS[group.slot].bg,
                            color: TASK_TIME_SLOT_COLORS[group.slot].fg,
                          },
                        ]}
                      >
                        {group.tasks.length}{" "}
                        {group.tasks.length === 1 ? "task" : "tasks"}
                      </Text>
                    </View>
                    {group.tasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        slot={group.slot}
                        editable={canWrite && isCheckedIn && !isCheckedOut}
                        onToggle={() => toggleTaskStatus(task)}
                        onComments={() => openComments(task)}
                      />
                    ))}
                  </View>
                ) : null,
              )}

              {tasks.length === 0 ? (
                <View style={styles.emptyTasks}>
                  <MaterialIcons name="checklist" size={34} color="#e2e8f0" />
                  <Text style={styles.emptyTasksText}>
                    No tasks found for today.
                  </Text>
                </View>
              ) : null}
            </View>

            {isFellow && isTeachingDay ? (
              <View style={styles.card}>
                <View style={styles.lessonHeader}>
                  <Text style={styles.cardTitle}>Daily Lesson Plan</Text>
                  <Text style={styles.teachingBadge}>Teaching Day</Text>
                </View>

                <Text style={styles.label}>Lesson Plan Notes *</Text>
                <TextInput
                  style={[
                    styles.lessonInput,
                    lessonPlanError ? { borderColor: "#ef4444" } : null,
                  ]}
                  value={lessonPlanText}
                  onChangeText={(text) => {
                    setLessonPlanText(text);
                    if (text.trim()) setLessonPlanError("");
                  }}
                  placeholder="Write your daily lesson plan here..."
                  placeholderTextColor="#94a3b8"
                  multiline
                  editable={canEditLessonPlan}
                />
                {lessonPlanError ? (
                  <Text style={styles.errorText}>{lessonPlanError}</Text>
                ) : null}

                {canEditLessonPlan ? (
                  <View style={styles.fileButtonsRow}>
                    <TouchableOpacity style={styles.fileButton} onPress={pickFiles}>
                      <MaterialIcons name="attach-file" size={16} color="#1d4ed8" />
                      <Text style={styles.fileButtonText}>Add files</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.fileButton} onPress={pickPhotos}>
                      <MaterialIcons name="photo-library" size={16} color="#1d4ed8" />
                      <Text style={styles.fileButtonText}>Add photos</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}

                {selectedFiles.map((file, index) => (
                  <View key={`new-${index}`} style={styles.fileRowNew}>
                    <MaterialIcons name="description" size={14} color="#1d4ed8" />
                    <Text style={styles.fileName} numberOfLines={1}>
                      {file.name}
                    </Text>
                    <TouchableOpacity
                      onPress={() =>
                        setSelectedFiles((prev) =>
                          prev.filter((_, i) => i !== index),
                        )
                      }
                    >
                      <MaterialIcons name="close" size={14} color="#ef4444" />
                    </TouchableOpacity>
                  </View>
                ))}

                {lessonPlanFiles.map((fileUrl, index) => (
                  <View key={`existing-${index}`} style={styles.fileRow}>
                    <MaterialIcons name="description" size={14} color="#64748b" />
                    <TouchableOpacity
                      style={{ flex: 1 }}
                      onPress={() => Linking.openURL(fileUrl)}
                    >
                      <Text style={styles.fileName} numberOfLines={1}>
                        {fileUrl.split("/").pop()}
                      </Text>
                    </TouchableOpacity>
                    {canEditLessonPlan ? (
                      <TouchableOpacity onPress={() => removeLessonPlanFile(index)}>
                        <MaterialIcons name="delete" size={14} color="#ef4444" />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ))}

                {canEditLessonPlan ? (
                  <TouchableOpacity
                    style={[
                      styles.primaryButton,
                      (uploadingLP ||
                        (!lessonPlanText.trim() && selectedFiles.length === 0)) && {
                        opacity: 0.5,
                      },
                    ]}
                    onPress={saveLessonPlan}
                    disabled={
                      uploadingLP ||
                      (!lessonPlanText.trim() && selectedFiles.length === 0)
                    }
                  >
                    {uploadingLP ? (
                      <ActivityIndicator color="#fff" size="small" />
                    ) : null}
                    <Text style={styles.primaryButtonText}>
                      {uploadingLP ? "Saving..." : "Save Lesson Plan"}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}
          </ScrollView>
        )}

        {toast ? (
          <View style={styles.toast}>
            <MaterialIcons name="info" size={18} color="#34d399" />
            <Text style={styles.toastText}>{toast}</Text>
          </View>
        ) : null}

        <CommentsModal
          visible={Boolean(commentsTask)}
          task={commentsTask}
          comments={comments}
          newComment={newComment}
          onChangeComment={setNewComment}
          onAdd={addComment}
          onClose={() => {
            setCommentsTask(null);
            void loadData();
          }}
        />
      </View>
    </Modal>
  );
}

function workspaceLabel(roleName?: string | null) {
  if (!roleName) return "Workspace";
  if (roleName === "FELLOW") return "Fellow Workspace";
  if (roleName === "PROGRAM_MANAGER") return "PM Workspace";
  if (roleName === "ADMIN") return "Executive Director Workspace";
  const pretty = roleName
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
  return `${pretty} Workspace`;
}

function InfoRow({
  label,
  value,
  valueColor,
}: {
  label: string;
  value: string;
  valueColor?: string;
}) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[styles.infoValue, valueColor ? { color: valueColor } : null]}>
        {value}
      </Text>
    </View>
  );
}

function SummaryStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: "emerald" | "rose";
}) {
  const color =
    tone === "emerald" ? "#047857" : tone === "rose" ? "#be123c" : "#334155";
  return (
    <View style={styles.summaryStat}>
      <Text style={[styles.summaryValue, { color }]}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={[styles.metricValue, { color: tone }]}>{value}</Text>
    </View>
  );
}

function LocationBlock({
  location,
  status,
  message,
  onRefresh,
}: {
  location: AttendancePosition | null;
  status: string;
  message: string;
  onRefresh: () => void;
}) {
  return (
    <View style={styles.locationBlock}>
      <View style={styles.locationBlockHeader}>
        <Text style={styles.label}>YOUR LOCATION</Text>
        <TouchableOpacity onPress={onRefresh} disabled={status === "locating"}>
          <Text style={styles.linkText}>
            {status === "locating" ? "Locating..." : "Refresh location"}
          </Text>
        </TouchableOpacity>
      </View>
      {location && hasAccuracy(location.accuracy) ? (
        <AttendanceLocation
          lat={location.lat}
          lng={location.lng}
          accuracy={location.accuracy}
        />
      ) : (
        <Text style={styles.locationMessage}>{message}</Text>
      )}
    </View>
  );
}

function TaskRow({
  task,
  checked,
  onToggle,
  onComments,
}: {
  task: DailyTask;
  checked: boolean;
  onToggle: () => void;
  onComments: () => void;
}) {
  return (
    <View style={styles.taskRow}>
      <TouchableOpacity
        style={[styles.checkbox, checked && styles.checkboxChecked]}
        onPress={onToggle}
      >
        {checked ? <MaterialIcons name="check" size={12} color="#fff" /> : null}
      </TouchableOpacity>
      <Text
        style={[styles.taskTitle, checked && styles.taskTitleDone]}
        numberOfLines={2}
      >
        {task.title}
      </Text>
      <TouchableOpacity style={styles.commentButton} onPress={onComments}>
        <MaterialIcons name="chat-bubble-outline" size={15} color="#1a7a5e" />
        <Text style={styles.commentCount}>{task.comments?.length || 0}</Text>
      </TouchableOpacity>
    </View>
  );
}

function TaskCard({
  task,
  slot,
  editable,
  onToggle,
  onComments,
}: {
  task: DailyTask;
  slot: TaskTimeSlot;
  editable: boolean;
  onToggle: () => void;
  onComments: () => void;
}) {
  const carried = isTaskCarriedForward(task);
  const completed = task.status === "Completed";
  const slotColors = TASK_TIME_SLOT_COLORS[slot];

  return (
    <View style={styles.taskCard}>
      <View style={styles.badgeRow}>
        <Text
          style={[
            styles.badge,
            { backgroundColor: slotColors.bg, color: slotColors.fg },
          ]}
        >
          {TASK_TIME_SLOT_LABELS[slot]}
        </Text>
        {carried ? (
          <Text style={[styles.badge, { backgroundColor: "#ffedd5", color: "#9a3412" }]}>
            {task.deadline && !task.assignedBy ? "Overdue" : "Carried Forward"}
          </Text>
        ) : null}
        {task.assignedBy ? (
          <Text style={[styles.badge, { backgroundColor: "#ccfbf1", color: "#115e59" }]}>
            Assigned
          </Text>
        ) : null}
        {task.priority && task.priority !== "Medium" ? (
          <Text
            style={[
              styles.badge,
              task.priority === "Urgent"
                ? { backgroundColor: "#ffe4e6", color: "#9f1239" }
                : task.priority === "High"
                  ? { backgroundColor: "#fef3c7", color: "#92400e" }
                  : { backgroundColor: "#f1f5f9", color: "#334155" },
            ]}
          >
            {task.priority}
          </Text>
        ) : null}
        <Text
          style={[
            styles.badge,
            task.isPlanned
              ? { backgroundColor: "#dbeafe", color: "#1e40af" }
              : { backgroundColor: "#ede9fe", color: "#5b21b6" },
          ]}
        >
          {task.isPlanned ? "Planned" : "Unplanned"}
        </Text>
        <Text
          style={[
            styles.badge,
            completed
              ? { backgroundColor: "#d1fae5", color: "#065f46" }
              : { backgroundColor: "#fef9c3", color: "#854d0e" },
            { marginLeft: "auto" },
          ]}
        >
          {completed ? "Completed" : "Pending"}
        </Text>
      </View>

      <View style={styles.taskCardBody}>
        <TouchableOpacity
          style={[styles.checkbox, completed && styles.checkboxChecked]}
          onPress={editable ? onToggle : undefined}
          disabled={!editable}
        >
          {completed ? <MaterialIcons name="check" size={12} color="#fff" /> : null}
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={[styles.taskTitle, completed && styles.taskTitleDone]}>
            {task.title}
          </Text>
          {task.description ? (
            <Text style={styles.taskDescription}>{task.description}</Text>
          ) : null}
          {task.deadline ? (
            <Text style={styles.taskDue}>
              Due {formatDisplayDate(task.deadline)}
            </Text>
          ) : null}
        </View>
        <TouchableOpacity style={styles.commentButton} onPress={onComments}>
          <MaterialIcons name="chat-bubble-outline" size={16} color="#64748b" />
          <Text style={styles.commentCount}>{task.comments?.length || 0}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function CommentsModal({
  visible,
  task,
  comments,
  newComment,
  onChangeComment,
  onAdd,
  onClose,
}: {
  visible: boolean;
  task: DailyTask | null;
  comments: TaskComment[];
  newComment: string;
  onChangeComment: (value: string) => void;
  onAdd: () => void;
  onClose: () => void;
}) {
  if (!visible) return null;

  return (
    <View style={[StyleSheet.absoluteFillObject, styles.commentOverlay]}>
      <View style={styles.commentCard}>
        <View style={styles.commentHeader}>
          <Text style={styles.commentTitle} numberOfLines={2}>
            {task?.title || "Task"}
          </Text>
          <TouchableOpacity onPress={onClose}>
            <MaterialIcons name="close" size={20} color="#64748b" />
          </TouchableOpacity>
        </View>

        <ScrollView style={{ maxHeight: 300 }}>
          {comments.length === 0 ? (
            <Text style={styles.emptyComments}>No comments yet.</Text>
          ) : (
            comments.map((comment) => (
              <View key={comment.id} style={styles.commentBubble}>
                <Text style={styles.commentAuthor}>
                  {comment.author?.name || "User"}
                </Text>
                <Text style={styles.commentText}>{comment.text}</Text>
              </View>
            ))
          )}
        </ScrollView>

        <View style={styles.commentComposer}>
          <TextInput
            style={styles.commentInput}
            value={newComment}
            onChangeText={onChangeComment}
            placeholder="Add a comment..."
            placeholderTextColor="#94a3b8"
          />
          <TouchableOpacity style={styles.commentPost} onPress={onAdd}>
            <Text style={styles.commentPostText}>Post</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  workspace: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
    color: "#1a7a5e",
    textTransform: "uppercase",
  },
  title: { fontSize: 20, fontWeight: "800", color: "#0f172a", marginTop: 2 },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#f1f5f9",
    alignItems: "center",
    justifyContent: "center",
  },
  loadingBox: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { padding: 14, paddingBottom: 40, gap: 12 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#eef2f7",
  },
  cardTitle: { fontSize: 16, fontWeight: "800", color: "#0f172a", marginBottom: 10 },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  infoLabel: { fontSize: 12, fontWeight: "600", color: "#64748b" },
  infoValue: { fontSize: 12, fontWeight: "700", color: "#0f172a" },
  locationBadge: {
    fontSize: 9,
    fontWeight: "800",
    textTransform: "uppercase",
    color: "#334155",
    backgroundColor: "#f1f5f9",
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
    overflow: "hidden",
  },
  locationMessage: { fontSize: 10, color: "#64748b", marginTop: 4 },
  linkText: { fontSize: 10, fontWeight: "800", color: "#1a7a5e", marginTop: 4 },
  locationHistory: {
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  selfieRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  selfie: { width: 52, height: 52, borderRadius: 8 },
  teachingToggle: {
    flexDirection: "row",
    backgroundColor: "#f1f5f9",
    borderRadius: 12,
    padding: 3,
    marginTop: 10,
    gap: 3,
  },
  teachingOption: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 8,
    borderRadius: 9,
  },
  teachingOptionActive: { backgroundColor: "#059669" },
  teachingOptionInactive: { backgroundColor: "#475569" },
  teachingOptionText: { fontSize: 11, fontWeight: "700", color: "#64748b" },
  teachingOptionTextActive: { color: "#fff" },
  metricsBox: { marginTop: 12 },
  metricsCaption: {
    fontSize: 9,
    color: "#64748b",
    textAlign: "center",
    marginBottom: 6,
  },
  metricsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  metric: {
    flexGrow: 1,
    minWidth: "30%",
    backgroundColor: "#f8fafc",
    borderRadius: 8,
    paddingVertical: 6,
    alignItems: "center",
  },
  metricLabel: {
    fontSize: 8,
    fontWeight: "800",
    color: "#64748b",
    textTransform: "uppercase",
  },
  metricValue: { fontSize: 11, fontWeight: "800", marginTop: 1 },
  holidayBox: {
    backgroundColor: "#f0f9ff",
    borderWidth: 1,
    borderColor: "#bae6fd",
    borderRadius: 8,
    padding: 8,
    marginTop: 10,
  },
  holidayText: { fontSize: 10, fontWeight: "700", color: "#075985", textAlign: "center" },
  warning: {
    fontSize: 10,
    fontWeight: "700",
    color: "#be123c",
    backgroundColor: "#fff1f2",
    borderWidth: 1,
    borderColor: "#fecdd3",
    borderRadius: 8,
    padding: 8,
    marginTop: 8,
    textAlign: "center",
  },
  successButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#059669",
    borderRadius: 10,
    paddingVertical: 12,
    marginTop: 10,
  },
  successButtonText: { color: "#fff", fontSize: 14, fontWeight: "800" },
  dangerButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#dc2626",
    borderRadius: 10,
    paddingVertical: 12,
    marginTop: 10,
  },
  dangerButtonText: { color: "#fff", fontSize: 14, fontWeight: "800" },
  completedBox: {
    backgroundColor: "#f1f5f9",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 10,
  },
  completedText: { fontSize: 13, fontWeight: "700", color: "#64748b" },
  taskComposer: { gap: 8, marginBottom: 12 },
  taskInput: {
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: "#0f172a",
  },
  taskComposerRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  slotChip: {
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  slotChipActive: { backgroundColor: "#1a7a5e", borderColor: "#1a7a5e" },
  slotChipText: { fontSize: 10, fontWeight: "700", color: "#475569" },
  slotChipTextActive: { color: "#fff" },
  addButton: {
    marginLeft: "auto",
    backgroundColor: "#2563eb",
    borderRadius: 9,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  addButtonText: { color: "#fff", fontSize: 12, fontWeight: "800" },
  taskGroupHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  taskGroupTitle: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1,
    color: "#64748b",
    textTransform: "uppercase",
  },
  taskGroupCount: {
    fontSize: 9,
    fontWeight: "800",
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
    overflow: "hidden",
  },
  taskCard: {
    backgroundColor: "#f8fafc",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 10,
    marginBottom: 8,
  },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 4, marginBottom: 6 },
  badge: {
    fontSize: 8,
    fontWeight: "800",
    textTransform: "uppercase",
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 2,
    overflow: "hidden",
  },
  taskCardBody: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: "#cbd5e1",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  checkboxChecked: { backgroundColor: "#1a7a5e", borderColor: "#1a7a5e" },
  taskTitle: { fontSize: 13, fontWeight: "600", color: "#0f172a" },
  taskTitleDone: { textDecorationLine: "line-through", color: "#94a3b8" },
  taskDescription: { fontSize: 11, color: "#64748b", marginTop: 2 },
  taskDue: { fontSize: 9, fontWeight: "700", color: "#64748b", marginTop: 2 },
  commentButton: { alignItems: "center", paddingHorizontal: 4 },
  commentCount: { fontSize: 9, color: "#64748b" },
  emptyTasks: { alignItems: "center", paddingVertical: 24, gap: 6 },
  emptyTasksText: { fontSize: 12, color: "#94a3b8" },
  lessonHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  teachingBadge: {
    fontSize: 8,
    fontWeight: "800",
    letterSpacing: 0.5,
    color: "#047857",
    backgroundColor: "#ecfdf5",
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 3,
    overflow: "hidden",
  },
  label: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5,
    color: "#64748b",
    textTransform: "uppercase",
    marginBottom: 5,
  },
  lessonInput: {
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 10,
    padding: 10,
    minHeight: 90,
    textAlignVertical: "top",
    fontSize: 13,
    color: "#0f172a",
  },
  errorText: { fontSize: 10, color: "#ef4444", marginTop: 4 },
  fileButtonsRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  fileButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderColor: "#bfdbfe",
    backgroundColor: "#eff6ff",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  fileButtonText: { fontSize: 11, fontWeight: "700", color: "#1d4ed8" },
  fileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#f8fafc",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 6,
  },
  fileRowNew: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#eff6ff",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 6,
  },
  fileName: { flex: 1, fontSize: 11, color: "#334155" },
  primaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#1a7a5e",
    borderRadius: 10,
    paddingVertical: 11,
    marginTop: 12,
  },
  primaryButtonText: { color: "#fff", fontSize: 13, fontWeight: "800" },
  summaryRow: { flexDirection: "row", gap: 8, marginBottom: 12 },
  summaryStat: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#eef2f7",
    paddingVertical: 12,
    alignItems: "center",
  },
  summaryValue: { fontSize: 22, fontWeight: "800" },
  summaryLabel: { fontSize: 8, fontWeight: "800", color: "#64748b", marginTop: 3 },
  taskRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#fff",
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 9,
    marginBottom: 6,
  },
  locationBlock: {
    backgroundColor: "#fff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 10,
    marginTop: 8,
  },
  locationBlockHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  actionsRow: { flexDirection: "row", gap: 8, marginTop: 12 },
  secondaryButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 9,
    alignItems: "center",
    paddingVertical: 11,
  },
  secondaryButtonText: { fontSize: 13, fontWeight: "800", color: "#334155" },
  toast: {
    position: "absolute",
    bottom: 24,
    left: 24,
    right: 24,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#0f172a",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  toastText: { flex: 1, color: "#fff", fontSize: 12, fontWeight: "700" },
  commentOverlay: {
    backgroundColor: "rgba(2,6,23,0.55)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    zIndex: 30,
  },
  commentCard: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 16,
  },
  commentHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 10,
  },
  commentTitle: { flex: 1, fontSize: 15, fontWeight: "800", color: "#0f172a" },
  emptyComments: { fontSize: 12, color: "#94a3b8", textAlign: "center", paddingVertical: 18 },
  commentBubble: {
    backgroundColor: "#f8fafc",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 8,
    marginBottom: 6,
  },
  commentAuthor: { fontSize: 10, fontWeight: "800", color: "#475569" },
  commentText: { fontSize: 12, color: "#334155", marginTop: 2 },
  commentComposer: { flexDirection: "row", gap: 8, marginTop: 10 },
  commentInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
    color: "#0f172a",
  },
  commentPost: {
    backgroundColor: "#1a7a5e",
    borderRadius: 8,
    paddingHorizontal: 14,
    justifyContent: "center",
  },
  commentPostText: { color: "#fff", fontSize: 12, fontWeight: "800" },
});
