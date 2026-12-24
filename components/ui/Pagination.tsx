import { UI } from "@/components/ui/kit";
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";

export function Pagination({
  currentPage,
  totalPages,
  totalItems,
  perPage = 10,
  onPageChange,
  compact,
}: {
  currentPage: number;
  totalPages?: number;
  totalItems?: number;
  perPage?: number;
  onPageChange: (page: number) => void;
  compact?: boolean;
}) {
  const [jumpTo, setJumpTo] = useState("");
  const safeTotal = Math.max(0, Number(totalItems) || 0);
  const pages = Math.max(1, totalPages || Math.ceil(safeTotal / Math.max(1, perPage)));
  const safePage = Math.min(Math.max(1, currentPage || 1), pages);
  const start = safeTotal ? (safePage - 1) * perPage + 1 : 0;
  const end = Math.min(safePage * perPage, safeTotal);

  useEffect(() => {
    if (onPageChange && currentPage > pages) onPageChange(pages);
  }, [currentPage, pages, onPageChange]);

  const go = () => {
    const value = Number(jumpTo);
    if (Number.isFinite(value) && value >= 1 && value <= pages) onPageChange(Math.floor(value));
    setJumpTo("");
  };

  return (
    <View style={styles.wrap}>
      {totalItems !== undefined ? (
        <Text style={styles.range}>Showing {start} to {end} of {safeTotal} entries</Text>
      ) : null}
      {pages > 1 ? (
        <View style={styles.controls}>
          <TouchableOpacity disabled={safePage <= 1} onPress={() => onPageChange(safePage - 1)} style={[styles.navButton, safePage <= 1 && styles.disabled]}>
            <Text style={styles.navText}>Prev</Text>
          </TouchableOpacity>
          <Text style={styles.pageIndicator}>Page {safePage} of {pages}</Text>
          <TouchableOpacity disabled={safePage >= pages} onPress={() => onPageChange(safePage + 1)} style={[styles.navButton, safePage >= pages && styles.disabled]}>
            <Text style={styles.navText}>Next</Text>
          </TouchableOpacity>
          <View style={styles.jumpGroup}>
            <TextInput
              value={jumpTo}
              onChangeText={setJumpTo}
              onSubmitEditing={go}
              keyboardType="number-pad"
              returnKeyType="go"
              placeholder="Page"
              placeholderTextColor="#94a3b8"
              style={styles.jumpInput}
              accessibilityLabel={`Go to page between 1 and ${pages}`}
            />
            <TouchableOpacity onPress={go} style={styles.goButton}>
              <Text style={styles.goText}>Go</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingVertical: 14, paddingHorizontal: 4, gap: 8, borderTopWidth: 1, borderTopColor: "#eef2f6", marginTop: 4 },
  range: { fontSize: 11, color: UI.muted, textAlign: "center" },
  controls: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 6 },
  navButton: { height: 30, paddingHorizontal: 10, borderRadius: 7, borderWidth: 1, borderColor: "#cbd5e1", alignItems: "center", justifyContent: "center", backgroundColor: "#fff" },
  navText: { fontSize: 11.5, fontWeight: "700", color: UI.text },
  disabled: { opacity: 0.4 },
  pageIndicator: { fontSize: 11.5, fontWeight: "700", color: "#475569", paddingHorizontal: 4 },
  jumpGroup: { flexDirection: "row", alignItems: "center", gap: 5, marginLeft: 2 },
  jumpInput: { width: 54, height: 30, borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 7, paddingHorizontal: 6, paddingTop: 0, paddingBottom: 0, textAlign: "center", textAlignVertical: "center", fontSize: 11.5, lineHeight: 14, color: UI.text, backgroundColor: "#fff" },
  goButton: { height: 30, paddingHorizontal: 9, borderRadius: 7, borderWidth: 1, borderColor: "#cbd5e1", alignItems: "center", justifyContent: "center", backgroundColor: "#fff" },
  goText: { fontSize: 11.5, fontWeight: "800", color: UI.text },
});
