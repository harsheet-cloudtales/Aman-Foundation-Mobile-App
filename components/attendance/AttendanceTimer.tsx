import type { AttendanceLogLike } from "@/lib/attendance";
import { parseLegacyTime } from "@/lib/attendance";
import { formatDuration, getISTDateKey } from "@/lib/time";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

export function AttendanceTimer({
  log,
  compact = false,
}: {
  log?: AttendanceLogLike | null;
  compact?: boolean;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!log || log.outtimelog) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [log]);

  if (!log || !log.intimelog) return null;

  const checkInAt = log.checkInAt
    ? new Date(log.checkInAt)
    : parseLegacyTime(log.intimelog, log.logdate);

  const isComplete = Boolean(log.outtimelog);

  let seconds = 0;
  if (isComplete) {
    seconds = Number(log.workSeconds) || 0;
    if (!seconds && checkInAt && log.checkOutAt) {
      seconds = Math.max(
        0,
        Math.floor(
          (new Date(log.checkOutAt).getTime() - checkInAt.getTime()) / 1000,
        ),
      );
    }
  } else if (checkInAt) {
    // Do not carry a running timer into the next IST day.
    if (getISTDateKey(checkInAt) !== getISTDateKey(new Date(now))) {
      seconds = 0;
    } else {
      seconds = Math.max(0, Math.floor((now - checkInAt.getTime()) / 1000));
    }
  }

  const label = isComplete ? "Worked" : "Working";

  if (compact) {
    return (
      <View
        style={[
          styles.compact,
          isComplete ? styles.compactDone : styles.compactRunning,
        ]}
      >
        <MaterialIcons
          name={isComplete ? "verified" : "timer"}
          size={15}
          color={isComplete ? "#475569" : "#047857"}
        />
        <Text
          style={[
            styles.compactText,
            { color: isComplete ? "#475569" : "#047857" },
          ]}
        >
          {formatDuration(seconds)}
        </Text>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.card,
        isComplete ? styles.cardDone : styles.cardRunning,
      ]}
    >
      <View>
        <Text style={styles.cardLabel}>{label.toUpperCase()} TIME</Text>
        <Text
          style={[
            styles.cardValue,
            { color: isComplete ? "#334155" : "#047857" },
          ]}
        >
          {formatDuration(seconds)}
        </Text>
      </View>
      <MaterialIcons
        name={isComplete ? "task-alt" : "timer"}
        size={24}
        color={isComplete ? "#94a3b8" : "#059669"}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  compact: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  compactRunning: {
    backgroundColor: "#ecfdf5",
    borderWidth: 1,
    borderColor: "#a7f3d0",
  },
  compactDone: { backgroundColor: "#f1f5f9" },
  compactText: { fontSize: 11, fontWeight: "700" },
  card: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
  },
  cardRunning: { backgroundColor: "#ecfdf5", borderColor: "#a7f3d0" },
  cardDone: { backgroundColor: "#f8fafc", borderColor: "#e2e8f0" },
  cardLabel: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1,
    color: "#64748b",
  },
  cardValue: {
    fontSize: 20,
    fontWeight: "800",
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
});
