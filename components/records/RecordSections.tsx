import { Badge, Card, InfoRow, UI, statusTone } from "@/components/ui/kit";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";

export interface DetailField {
  label: string;
  value?: React.ReactNode;
}

export function FieldList({ fields }: { fields: DetailField[] }) {
  const visible = fields.filter((field) => field.value !== undefined && field.value !== null && field.value !== "");
  return (
    <>
      {visible.map((field) => (
        <InfoRow key={field.label} label={field.label} value={field.value} />
      ))}
    </>
  );
}

export interface ListRowModel {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  onPress?: () => void;
}

export function RecordListSection({
  title,
  items,
  empty = "No records available.",
  renderSubtitle,
}: {
  title: string;
  items: ListRowModel[];
  empty?: string;
  renderSubtitle?: (item: ListRowModel) => string;
}) {
  return (
    <Card>
      <Text style={styles.sectionTitle}>{title} ({items.length})</Text>
      {!items.length ? <Text style={styles.muted}>{empty}</Text> : null}
      {items.map((item) => {
        const content = (
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{item.title}</Text>
              {item.subtitle || renderSubtitle ? <Text style={styles.rowSubtitle}>{item.subtitle || renderSubtitle?.(item)}</Text> : null}
            </View>
            {item.badge ? <Badge label={item.badge} tone={statusTone(item.badge)} /> : null}
            {item.onPress ? <MaterialIcons name="chevron-right" size={18} color="#94a3b8" /> : null}
          </View>
        );
        return item.onPress ? (
          <TouchableOpacity key={item.id} onPress={item.onPress}>{content}</TouchableOpacity>
        ) : (
          <View key={item.id}>{content}</View>
        );
      })}
    </Card>
  );
}

/** Small helper for text safely extracted from API records. */
export function text(value: unknown, fallback = ""): string {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return fallback;
}

export function dateText(value: unknown): string {
  if (!value) return "";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return text(value);
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function nameOf(value: unknown, fallback = "—"): string {
  if (!value || typeof value !== "object") return fallback;
  const record = value as Record<string, unknown>;
  return text(record.name || record.title || record.displayName || record.label, fallback);
}

const styles = StyleSheet.create({
  sectionTitle: { fontSize: 15, fontWeight: "800", color: UI.text, marginBottom: 9 },
  muted: { fontSize: 13, color: UI.muted, lineHeight: 19 },
  row: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 10, borderTopWidth: 1, borderTopColor: "#f1f5f9" },
  rowTitle: { fontSize: 14, fontWeight: "600", color: UI.text },
  rowSubtitle: { fontSize: 12, color: UI.muted, marginTop: 3, lineHeight: 17 },
});
