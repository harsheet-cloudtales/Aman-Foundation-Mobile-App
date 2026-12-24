import { attendanceApi, type TodayLeaveItem } from "@/lib/services/attendance";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

/** Web-parity OnLeaveToday banner for the Attendance Logs ledger. */
export function OnLeaveToday() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<TodayLeaveItem[]>([]);
  const [hasTeam, setHasTeam] = useState(false);

  useEffect(() => {
    let cancelled = false;
    attendanceApi
      .todayLeaves()
      .then((json) => {
        if (cancelled) return;
        if (json.success) {
          setItems(json.data || []);
          setHasTeam(Boolean(json.meta?.hasTeam));
        } else {
          setItems([]);
          setHasTeam(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setItems([]);
          setHasTeam(false);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading || !hasTeam) return null;

  return (
    <View style={styles.banner}>
      <View style={styles.headingRow}>
        <MaterialIcons name="event-busy" size={19} color="#d97706" />
        <Text style={styles.heading}>ON LEAVE TODAY</Text>
        <View style={styles.countBadge}>
          <Text style={styles.countText}>{items.length}</Text>
        </View>
      </View>
      {items.length === 0 ? (
        <Text style={styles.emptyText}>No one is on leave today.</Text>
      ) : (
        <View style={styles.chips}>
          {items.map((leave) => {
            const name = leave.user?.name || "Employee";
            const initial = name.charAt(0).toUpperCase();
            const leaveTypes = leave.leaveTypes || [];
            return (
              <View key={leave.id} style={styles.chip}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{initial}</Text>
                </View>
                <Text style={styles.chipName} numberOfLines={1}>
                  {name}
                </Text>
                {leaveTypes.length > 0 ? (
                  <Text style={styles.chipType} numberOfLines={1}>
                    · {leaveTypes.join(", ")}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "#fef3c7",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 14,
    gap: 8,
  },
  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  heading: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1,
    color: "#92400e",
  },
  countBadge: {
    backgroundColor: "#fef3c7",
    borderWidth: 1,
    borderColor: "#fde68a",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 1,
  },
  countText: { fontSize: 10.5, fontWeight: "800", color: "#92400e" },
  emptyText: { fontSize: 12, color: "#b45309" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.85)",
    borderWidth: 1,
    borderColor: "#fef3c7",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    maxWidth: "100%",
    gap: 5,
  },
  avatar: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#fef3c7",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 10.5, fontWeight: "800", color: "#b45309" },
  chipName: { fontSize: 11, fontWeight: "700", color: "#334155", maxWidth: 150 },
  chipType: { fontSize: 10.5, color: "#b45309", maxWidth: 150 },
});
