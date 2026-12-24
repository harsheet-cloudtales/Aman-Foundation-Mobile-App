import { api } from "@/lib/api";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

interface Holiday {
  name?: string;
  type?: string | null;
  description?: string | null;
}

const holidayTypeLabel = (type?: string | null) => {
  if (type === "RESTRICTED") return "Restricted holiday";
  if (type === "OPTIONAL") return "Optional holiday";
  return "Public holiday";
};

export function HolidayBanner() {
  const [holiday, setHoliday] = useState<Holiday | null>(null);

  useEffect(() => {
    let cancelled = false;

    api
      .get<{ success: boolean; data: Holiday | null }>("/api/holidays/today")
      .then((json) => {
        if (!cancelled && json?.success) setHoliday(json.data ?? null);
      })
      .catch(() => {
        // Holidays are optional decoration; ignore failures.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (!holiday?.name) return null;

  return (
    <View style={styles.banner}>
      <MaterialIcons name="celebration" size={22} color="#0284c7" />
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>Today is a holiday: {holiday.name}</Text>
        <Text style={styles.subtitle}>
          {holidayTypeLabel(holiday.type)}
          {holiday.description ? ` · ${holiday.description}` : ""}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: "#f0f9ff",
    borderWidth: 1,
    borderColor: "#bae6fd",
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
  },
  title: { fontSize: 13, fontWeight: "700", color: "#0c4a6e" },
  subtitle: { fontSize: 11, color: "#075985", marginTop: 2 },
});
