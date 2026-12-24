import React from "react";
import { StyleSheet, Text, View } from "react-native";

const STATUS_COLORS: Record<string, { bg: string; fg: string }> = {
  PENDING: { bg: "#fef9c3", fg: "#854d0e" },
  APPROVED: { bg: "#d1fae5", fg: "#065f46" },
  REJECTED: { bg: "#ffe4e6", fg: "#be123c" },
  REVERTED: { bg: "#fef3c7", fg: "#b45309" },
  COMPLETED: { bg: "#dbeafe", fg: "#1d4ed8" },
};

/** Travel status pill with the web app's exact status colour mapping. */
export function TravelStatusBadge({ status }: { status?: string | null }) {
  const key = String(status || "").toUpperCase();
  const palette = STATUS_COLORS[key] || { bg: "#f3f4f6", fg: "#1f2937" };
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Text style={[styles.text, { color: palette.fg }]}>{key || "—"}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    alignSelf: "flex-start",
  },
  text: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 0.2,
  },
});
