import { toneStyle } from "@/constants/appTheme";
import type { KpiDefinition } from "@/lib/navigation";
import { MaterialIcons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

export function KpiCard({
  kpi,
  value,
}: {
  kpi: KpiDefinition;
  value?: number | null;
}) {
  const tone = toneStyle(kpi.tone);

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <Text style={styles.label} numberOfLines={2}>
          {kpi.label}
        </Text>
        <View style={[styles.icon, { backgroundColor: tone.bg }]}>
          <MaterialIcons name={kpi.icon as never} size={18} color={tone.fg} />
        </View>
      </View>
      <Text style={styles.value}>{typeof value === "number" ? value : 0}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "100%",
    minHeight: 104,
    backgroundColor: "#ffffff",
    borderRadius: 12,
    padding: 13,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  topRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  label: { flex: 1, fontSize: 12, fontWeight: "600", color: "#475569" },
  icon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  value: { fontSize: 23, fontWeight: "800", color: "#191c1d", marginTop: 6 },
});
