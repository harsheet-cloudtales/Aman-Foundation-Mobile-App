import { WebModal } from "@/components/ui/WebModal";
import { formatLeaveDateOnly } from "@/lib/attendanceDetail";
import type { AttendanceLeave } from "@/lib/services/attendance";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

/** Approved leave details modal from the Monthly Attendance calendar. */
export function LeaveDetailsModal({
  leave,
  onClose,
}: {
  leave: AttendanceLeave | null;
  onClose: () => void;
}) {
  if (!leave) return null;

  const startLabel = leave.startDate ? formatLeaveDateOnly(leave.startDate) : leave.dates || "";
  const endLabel = leave.endDate ? formatLeaveDateOnly(leave.endDate) : "";
  const showRange =
    Boolean(leave.startDate && leave.endDate) && startLabel !== endLabel;
  const datesLabel = showRange ? `${startLabel} – ${endLabel}` : startLabel;

  return (
    <WebModal
      visible
      title={leave.type || "Leave"}
      subtitle="Approved Leave"
      icon="event-available"
      onClose={onClose}
    >
      <View style={{ gap: 12 }}>
        <View style={styles.row}>
          <Text style={styles.label}>Dates</Text>
          <Text style={styles.value}>{datesLabel}</Text>
        </View>
        {leave.days !== null && leave.days !== undefined && leave.days !== "" ? (
          <View style={styles.row}>
            <Text style={styles.label}>Days</Text>
            <Text style={styles.value}>{leave.days}</Text>
          </View>
        ) : null}
        {leave.reason ? (
          <View>
            <Text style={[styles.label, { marginBottom: 5 }]}>Reason</Text>
            <View style={styles.reasonBox}>
              <Text style={styles.reasonText}>{leave.reason}</Text>
            </View>
          </View>
        ) : null}
      </View>
    </WebModal>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 14,
  },
  label: { fontSize: 13, color: "#6b7280" },
  value: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: "700",
    color: "#1f2937",
    textAlign: "right",
  },
  reasonBox: {
    backgroundColor: "#f9fafb",
    borderWidth: 1,
    borderColor: "#f3f4f6",
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  reasonText: { fontSize: 13.5, color: "#1f2937", lineHeight: 19 },
});
