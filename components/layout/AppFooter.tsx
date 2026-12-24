import { AppColors } from "@/constants/appTheme";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

export function AppFooter() {
  return (
    <View style={styles.footer}>
      <View style={styles.topRow}>
        <Text style={styles.brand}>Aman Foundation</Text>
        <Text style={styles.copy}>© 2026 Aman Foundation Impact Systems</Text>
      </View>
      <View style={styles.links}>
        <Text style={styles.link}>Privacy Policy</Text>
        <Text style={styles.link}>Terms of Service</Text>
        <Text style={styles.link}>Impact Data Transparency</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: {
    backgroundColor: "#f8fafc",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
  },
  topRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  brand: { fontSize: 11, fontWeight: "800", color: "#0f172a" },
  copy: { fontSize: 10, color: "#94a3b8" },
  links: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 14,
    marginTop: 4,
  },
  link: { fontSize: 10, color: AppColors.textMuted },
});
