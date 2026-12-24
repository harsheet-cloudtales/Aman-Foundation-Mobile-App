import { toneStyle } from "@/constants/appTheme";
import type { NavSection } from "@/lib/navigation";
import { MaterialIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

export function SectionCard({ section }: { section: NavSection }) {
  const router = useRouter();
  const tone = toneStyle(section.tone);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={[styles.icon, { backgroundColor: tone.bg }]}>
          <MaterialIcons
            name={section.icon as never}
            size={18}
            color={tone.fg}
          />
        </View>
        <Text style={styles.title}>{section.title}</Text>
      </View>

      {section.links.map((link) => (
        <TouchableOpacity
          key={link.key}
          style={styles.link}
          onPress={() => router.push(link.route as never)}
          activeOpacity={0.7}
        >
          <MaterialIcons
            name={link.icon as never}
            size={18}
            color="#64748b"
          />
          <Text style={styles.linkText} numberOfLines={2}>
            {link.label}
          </Text>
          <MaterialIcons name="arrow-forward" size={17} color={tone.fg} />
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#eef2f7",
    shadowColor: "#0f172a",
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 8,
  },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 16, fontWeight: "800", color: "#191c1d" },
  link: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingVertical: 11,
    paddingHorizontal: 11,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginTop: 6,
    backgroundColor: "#fff",
  },
  linkText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
  },
});
