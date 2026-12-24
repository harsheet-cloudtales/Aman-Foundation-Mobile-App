import { WebModal } from "@/components/ui/WebModal";
import { UI } from "@/components/ui/kit";
import { formatDate } from "@/lib/format";
import type { AttendanceLogRecord } from "@/lib/services/attendance";
import {
  TASK_TIME_SLOT_COLORS,
  TASK_TIME_SLOT_LABELS,
  normalizeTaskTimeSlot,
} from "@/lib/tasks";
import { MaterialIcons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { AttendanceLocation } from "./AttendanceLocation";

/** Daily Tasks detail modal from the Attendance Logs ledger. */
export function DailyTasksModal({
  visible,
  log,
  onClose,
}: {
  visible: boolean;
  log: AttendanceLogRecord | null;
  onClose: () => void;
}) {
  if (!log) return null;
  const checklistItems = Array.isArray(log.taskDetails) ? log.taskDetails : [];
  const title = `Daily Tasks${log.logdate ? ` — ${formatDate(log.logdate)}` : ""}`;

  return (
    <WebModal
      visible={visible}
      title={title}
      onClose={onClose}
      footer={
        <TouchableOpacity style={styles.closeButton} onPress={onClose}>
          <Text style={styles.closeButtonText}>Close</Text>
        </TouchableOpacity>
      }
    >
      {checklistItems.length > 0 ? (
        <View>
          <Text style={styles.listHeading}>Checklist Items:</Text>
          <View style={{ gap: 9 }}>
            {checklistItems.map((item, index) => {
              const completed = Boolean(item.completed);
              const slot = normalizeTaskTimeSlot(item.timeSlot);
              const colors = TASK_TIME_SLOT_COLORS[slot];
              return (
                <View key={item.id || String(index)} style={styles.taskRow}>
                  <MaterialIcons
                    name={completed ? "check-circle" : "radio-button-unchecked"}
                    size={20}
                    color={completed ? "#22c55e" : "#9ca3af"}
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
                        completed && styles.taskTextDone,
                      ]}
                    >
                      {item.text}
                    </Text>
                    {item.description ? (
                      <Text style={styles.taskDescription}>{item.description}</Text>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      ) : (
        <Text style={styles.emptyText}>No checklist items available</Text>
      )}

      <View style={styles.divider} />
      <View style={styles.locationGrid}>
        <View style={styles.locationCard}>
          <Text style={styles.locationLabel}>Check In</Text>
          <Text style={styles.locationTime}>{log.intimelog || "N/A"}</Text>
          <AttendanceLocation
            lat={log.checkInLat}
            lng={log.checkInLng}
            accuracy={log.checkInAccuracy}
          />
        </View>
        <View style={styles.locationCard}>
          <Text style={styles.locationLabel}>Check Out</Text>
          <Text style={styles.locationTime}>{log.outtimelog || "N/A"}</Text>
          <AttendanceLocation
            lat={log.checkOutLat}
            lng={log.checkOutLng}
            accuracy={log.checkOutAccuracy}
          />
        </View>
      </View>
    </WebModal>
  );
}

const styles = StyleSheet.create({
  listHeading: {
    fontSize: 14,
    fontWeight: "700",
    color: "#374151",
    marginBottom: 8,
  },
  taskRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 7,
  },
  slotBadge: {
    alignSelf: "flex-start",
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginBottom: 3,
  },
  slotText: {
    fontSize: 9,
    fontWeight: "800",
    textTransform: "uppercase",
  },
  taskText: { fontSize: 14, color: "#374151", lineHeight: 20 },
  taskTextDone: {
    color: "#4b5563",
    textDecorationLine: "line-through",
  },
  taskDescription: { fontSize: 12, color: UI.muted, marginTop: 2, lineHeight: 17 },
  emptyText: { fontSize: 14, color: "#6b7280" },
  divider: {
    height: 1,
    backgroundColor: "#e5e7eb",
    marginTop: 16,
    marginBottom: 16,
  },
  locationGrid: { flexDirection: "row", gap: 10 },
  locationCard: {
    flex: 1,
    backgroundColor: "#f9fafb",
    borderRadius: 9,
    padding: 12,
    minWidth: 0,
  },
  locationLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: "#6b7280",
    textTransform: "uppercase",
    marginBottom: 4,
  },
  locationTime: {
    fontSize: 14,
    fontWeight: "800",
    color: "#1f2937",
    marginBottom: 5,
  },
  closeButton: {
    alignSelf: "flex-end",
    backgroundColor: "#2563eb",
    borderRadius: 9,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  closeButtonText: { color: "#ffffff", fontSize: 13.5, fontWeight: "800" },
});
