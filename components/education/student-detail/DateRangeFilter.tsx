import { WebDateField } from "@/components/ui/FormFields";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { EDU } from "../educationTheme";

/** Mobile layout of the web DateRangeFilter (From / To / Clear). */
export function DateRangeFilter({
  from,
  to,
  onFromChange,
  onToChange,
}: {
  from: string;
  to: string;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
}) {
  const hasRange = Boolean(from || to);
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <WebDateField
          label="From"
          compact
          value={from}
          onChange={onFromChange}
          containerStyle={styles.field}
        />
        <WebDateField
          label="To"
          compact
          value={to}
          onChange={onToChange}
          containerStyle={styles.field}
        />
      </View>
      {hasRange ? (
        <TouchableOpacity
          onPress={() => {
            onFromChange("");
            onToChange("");
          }}
          style={styles.clearButton}
          activeOpacity={0.75}
        >
          <Text style={styles.clearText}>Clear</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: "100%" },
  row: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  field: { flex: 1, minWidth: 0, marginBottom: 0 },
  clearButton: {
    alignSelf: "flex-start",
    marginTop: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  clearText: { fontSize: 12, fontWeight: "600", color: EDU.onSurfaceVariant },
});
