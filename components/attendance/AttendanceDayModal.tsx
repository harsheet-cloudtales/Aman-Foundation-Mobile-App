import { PhotoLightbox } from "@/components/ui/PhotoLightbox";
import { WebModal } from "@/components/ui/WebModal";
import { SHIFT_LABEL } from "@/lib/attendance";
import type { ProcessedAttendanceDay } from "@/lib/attendanceDetail";
import { formatDate } from "@/lib/format";
import { resolveMediaUrl } from "@/lib/media";
import {
  TASK_TIME_SLOT_COLORS,
  TASK_TIME_SLOT_LABELS,
  normalizeTaskTimeSlot,
} from "@/lib/tasks";
import { MaterialIcons } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import React, { useState } from "react";
import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { AttendanceLocation } from "./AttendanceLocation";

const IMAGE_FILE_REGEX = /\.(jpg|jpeg|png|gif|webp)(\?.*)?$/i;

function ExtraMetric({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  return (
    <View style={styles.metricBox}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={[styles.metricValue, { color }]}>{value}</Text>
    </View>
  );
}

/** Day details modal containing attendance summary, tasks and lesson plan. */
export function AttendanceDayModal({
  day,
  showLessonPlan,
  onClose,
}: {
  day: ProcessedAttendanceDay | null;
  showLessonPlan: boolean;
  onClose: () => void;
}) {
  const [previewImage, setPreviewImage] = useState<{
    src: string;
    alt: string;
  } | null>(null);

  if (!day) return null;

  const metrics = day.metrics;
  const autoClosed = Boolean(metrics?.autoClosed);
  const checkInSelfie = resolveMediaUrl(day.checkInSelfie);
  const checkOutSelfie = resolveMediaUrl(day.checkOutSelfie);
  const lessonPlanFiles = Array.isArray(day.lessonPlanFiles)
    ? day.lessonPlanFiles
    : [];
  const hasLessonPlan =
    Boolean(day.lessonPlanText) || lessonPlanFiles.length > 0;
  const tasks = Array.isArray(day.taskDetails) ? day.taskDetails : [];

  const openFile = (fileUrl: string) => {
    const resolved = resolveMediaUrl(fileUrl) || fileUrl;
    void WebBrowser.openBrowserAsync(resolved);
  };

  return (
    <>
      <WebModal
        visible
        title={`Details for ${formatDate(day.logdate || day.createdAt)}`}
        icon="event-note"
        onClose={onClose}
      >
        <View style={{ gap: 12 }}>
          <View style={styles.gridRow}>
            <View style={styles.checkCard}>
              <Text style={styles.cardHeading}>Check In</Text>
              <Text style={styles.time}>{day.intimelog || "N/A"}</Text>
              <AttendanceLocation
                lat={day.checkInLat}
                lng={day.checkInLng}
                accuracy={day.checkInAccuracy}
              />
              {checkInSelfie ? (
                <View style={{ marginTop: 10 }}>
                  <Text style={styles.selfieLabel}>Selfie</Text>
                  <TouchableOpacity
                    onPress={() =>
                      setPreviewImage({ src: checkInSelfie, alt: "Check-in selfie" })
                    }
                  >
                    <Image
                      source={{ uri: checkInSelfie }}
                      style={styles.selfie}
                      resizeMode="cover"
                    />
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>

            <View style={styles.checkCard}>
              <Text style={styles.cardHeading}>Check Out</Text>
              <Text style={styles.time}>{day.outtimelog || "N/A"}</Text>
              <AttendanceLocation
                lat={day.checkOutLat}
                lng={day.checkOutLng}
                accuracy={day.checkOutAccuracy}
              />
              {checkOutSelfie ? (
                <View style={{ marginTop: 10 }}>
                  <Text style={styles.selfieLabel}>Selfie</Text>
                  <TouchableOpacity
                    onPress={() =>
                      setPreviewImage({ src: checkOutSelfie, alt: "Check-out selfie" })
                    }
                  >
                    <Image
                      source={{ uri: checkOutSelfie }}
                      style={styles.selfie}
                      resizeMode="cover"
                    />
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          </View>

          <View style={styles.workHoursCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardHeading}>Work Hours</Text>
              <Text style={styles.time}>
                {autoClosed ? "—" : day.workhours || "N/A"}
              </Text>
            </View>
            <View style={styles.statusBadge}>
              <Text style={styles.statusText}>{day.status}</Text>
            </View>
          </View>

          <View style={styles.extraCard}>
            <View style={styles.extraHeader}>
              <Text style={styles.extraTitle}>EXTRA HOURS BREAKDOWN</Text>
              <Text style={styles.shiftLabel}>{SHIFT_LABEL}</Text>
            </View>
            {autoClosed ? (
              <View style={styles.autoWarning}>
                <Text style={styles.autoWarningText}>
                  This shift was auto-closed at midnight, so extra time is not counted.
                </Text>
              </View>
            ) : null}
            <View style={styles.metricsGrid}>
              <ExtraMetric
                label="Early In"
                value={metrics?.earlyHours || "0h 0m"}
                color="#b45309"
              />
              <ExtraMetric
                label="Late In"
                value={metrics?.lateInHours || "0h 0m"}
                color="#be123c"
              />
              <ExtraMetric
                label="Early Out"
                value={metrics?.earlyOutHours || "0h 0m"}
                color="#c2410c"
              />
              <ExtraMetric
                label="Late Out"
                value={metrics?.lateHours || "0h 0m"}
                color="#4338ca"
              />
              <ExtraMetric
                label="Extra Worked"
                value={autoClosed ? "—" : metrics?.extraHours || "0h 0m"}
                color="#047857"
              />
            </View>
          </View>

          <View>
            <Text style={styles.sectionTitle}>Daily Tasks Recorded</Text>
            <View style={styles.tasksBox}>
              {tasks.length > 0 ? (
                tasks.map((task, index) => {
                  const slot = normalizeTaskTimeSlot(task.timeSlot);
                  const colors = TASK_TIME_SLOT_COLORS[slot];
                  return (
                    <View key={task.id || String(index)} style={styles.taskRow}>
                      <MaterialIcons
                        name={
                          task.completed
                            ? "check-circle"
                            : "radio-button-unchecked"
                        }
                        size={18}
                        color={task.completed ? "#10b981" : "#9ca3af"}
                      />
                      <View style={{ flex: 1 }}>
                        <View
                          style={[
                            styles.slotBadge,
                            { backgroundColor: colors.bg },
                          ]}
                        >
                          <Text style={[styles.slotText, { color: colors.fg }]}>
                            {TASK_TIME_SLOT_LABELS[slot]}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.taskText,
                            task.completed && styles.taskTextDone,
                          ]}
                        >
                          {task.text}
                        </Text>
                        {task.description ? (
                          <Text style={styles.taskDescription}>
                            {task.description}
                          </Text>
                        ) : null}
                        {task.completed && task.completionDate ? (
                          <Text style={styles.completionText}>
                            Completed on {formatDate(task.completionDate)}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  );
                })
              ) : (
                <Text style={styles.emptyText}>
                  No tasks recorded on this day.
                </Text>
              )}
            </View>
          </View>

          {showLessonPlan && hasLessonPlan ? (
            <View>
              <Text style={styles.sectionTitle}>Daily Lesson Plan</Text>
              <View style={styles.lessonBox}>
                {day.lessonPlanText ? (
                  <View>
                    <Text style={styles.lessonLabel}>Plan Notes</Text>
                    <Text style={styles.lessonText}>{day.lessonPlanText}</Text>
                  </View>
                ) : null}
                {lessonPlanFiles.length > 0 ? (
                  <View>
                    <Text style={styles.lessonLabel}>Attached Files</Text>
                    <View style={{ gap: 8 }}>
                      {lessonPlanFiles.map((fileUrl, index) => {
                        const resolved = resolveMediaUrl(fileUrl) || fileUrl;
                        const filename =
                          fileUrl.split("/").pop() || `Lesson plan ${index + 1}`;
                        if (IMAGE_FILE_REGEX.test(fileUrl)) {
                          return (
                            <TouchableOpacity
                              key={`${fileUrl}-${index}`}
                              onPress={() =>
                                setPreviewImage({
                                  src: resolved,
                                  alt: `Lesson plan ${index + 1}`,
                                })
                              }
                            >
                              <Image
                                source={{ uri: resolved }}
                                style={styles.lessonImage}
                                resizeMode="contain"
                              />
                            </TouchableOpacity>
                          );
                        }
                        return (
                          <TouchableOpacity
                            key={`${fileUrl}-${index}`}
                            style={styles.fileRow}
                            onPress={() => openFile(fileUrl)}
                          >
                            <MaterialIcons
                              name="description"
                              size={17}
                              color="#2563eb"
                            />
                            <Text style={styles.fileName} numberOfLines={1}>
                              {filename}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                ) : null}
              </View>
            </View>
          ) : null}
        </View>
      </WebModal>

      <PhotoLightbox
        visible={Boolean(previewImage)}
        src={previewImage?.src}
        alt={previewImage?.alt}
        onClose={() => setPreviewImage(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  gridRow: { flexDirection: "row", gap: 10, alignItems: "stretch" },
  checkCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: "#f9fafb",
    borderRadius: 9,
    padding: 12,
  },
  cardHeading: {
    fontSize: 10,
    fontWeight: "700",
    color: "#6b7280",
    textTransform: "uppercase",
    marginBottom: 4,
  },
  time: { fontSize: 14.5, fontWeight: "800", color: "#1f2937", marginBottom: 5 },
  selfieLabel: {
    fontSize: 9.5,
    fontWeight: "700",
    color: "#6b7280",
    textTransform: "uppercase",
    marginBottom: 4,
  },
  selfie: {
    width: 82,
    height: 82,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },
  workHoursCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#f9fafb",
    borderRadius: 9,
    padding: 12,
  },
  statusBadge: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  statusText: {
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.5,
    color: "#1f2937",
    textTransform: "uppercase",
  },
  extraCard: {
    borderWidth: 1,
    borderColor: "#d1fae5",
    backgroundColor: "rgba(236,253,245,0.65)",
    borderRadius: 9,
    padding: 12,
  },
  extraHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    marginBottom: 9,
    flexWrap: "wrap",
  },
  extraTitle: {
    fontSize: 10.5,
    fontWeight: "800",
    letterSpacing: 0.4,
    color: "#065f46",
  },
  shiftLabel: { fontSize: 9.5, fontWeight: "700", color: "#047857" },
  autoWarning: {
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "#fef3c7",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 9,
  },
  autoWarningText: { fontSize: 11, fontWeight: "600", color: "#b45309", lineHeight: 16 },
  metricsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  metricBox: {
    width: "48%",
    flexGrow: 1,
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.85)",
    borderWidth: 1,
    borderColor: "#d1fae5",
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  metricLabel: {
    fontSize: 8.5,
    fontWeight: "800",
    letterSpacing: 0.3,
    color: "#64748b",
    textTransform: "uppercase",
    marginBottom: 3,
    textAlign: "center",
  },
  metricValue: { fontSize: 12.5, fontWeight: "800" },
  sectionTitle: {
    fontSize: 13.5,
    fontWeight: "800",
    color: "#1f2937",
    marginBottom: 8,
  },
  tasksBox: {
    backgroundColor: "#f9fafb",
    borderWidth: 1,
    borderColor: "#f3f4f6",
    borderRadius: 9,
    padding: 11,
    gap: 9,
  },
  taskRow: { flexDirection: "row", alignItems: "flex-start", gap: 7 },
  slotBadge: {
    alignSelf: "flex-start",
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginBottom: 3,
  },
  slotText: { fontSize: 9, fontWeight: "800", textTransform: "uppercase" },
  taskText: { fontSize: 13.5, fontWeight: "700", color: "#1f2937", lineHeight: 19 },
  taskTextDone: {
    fontWeight: "400",
    color: "#6b7280",
    textDecorationLine: "line-through",
  },
  taskDescription: { fontSize: 12, color: "#64748b", marginTop: 2, lineHeight: 17 },
  completionText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#059669",
    marginTop: 3,
  },
  emptyText: { fontSize: 12, color: "#6b7280", textAlign: "center", paddingVertical: 6 },
  lessonBox: {
    backgroundColor: "#f9fafb",
    borderWidth: 1,
    borderColor: "#f3f4f6",
    borderRadius: 9,
    padding: 11,
    gap: 12,
  },
  lessonLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: "#6b7280",
    textTransform: "uppercase",
    marginBottom: 4,
  },
  lessonText: { fontSize: 13.5, color: "#1f2937", lineHeight: 20 },
  lessonImage: {
    width: "100%",
    height: 170,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    backgroundColor: "#ffffff",
  },
  fileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  fileName: { flex: 1, fontSize: 13, color: "#2563eb", fontWeight: "600" },
});
