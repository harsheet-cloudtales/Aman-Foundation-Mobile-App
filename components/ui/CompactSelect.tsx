import { UI } from "@/components/ui/kit";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

export interface CompactOption { label: string; value: string }

/** Compact filter select matching the web dashboard/tasks controls (h-8, rounded-lg, text-xs). */
export function CompactSelect({
  value,
  options,
  onChange,
  placeholder = "Select",
  style,
}: {
  value: string;
  options: CompactOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  style?: object;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);
  return (
    <>
      <TouchableOpacity style={[styles.trigger, style]} onPress={() => setOpen(true)} activeOpacity={0.75}>
        <Text style={styles.triggerText} numberOfLines={1}>{selected?.label || placeholder}</Text>
        <MaterialIcons name="expand-more" size={17} color="#64748b" />
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.overlay} onPress={() => setOpen(false)}>
          <Pressable style={styles.panel} onPress={(event) => event.stopPropagation()}>
            <ScrollView style={{ maxHeight: 360 }}>
              {options.map((option) => (
                <TouchableOpacity key={option.value} onPress={() => { onChange(option.value); setOpen(false); }} style={styles.option}>
                  <Text style={[styles.optionText, option.value === value && { color: UI.primary, fontWeight: "800" }]}>{option.label}</Text>
                  {option.value === value ? <MaterialIcons name="check" size={17} color={UI.primary} /> : null}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { height: 32, minWidth: 86, flexDirection: "row", alignItems: "center", gap: 3, borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 8, paddingLeft: 9, paddingRight: 5, backgroundColor: "#fff" },
  triggerText: { flex: 1, fontSize: 11.5, fontWeight: "600", color: "#334155" },
  overlay: { flex: 1, backgroundColor: "rgba(15,23,42,0.25)", justifyContent: "center", paddingHorizontal: 32 },
  panel: { backgroundColor: "#fff", borderRadius: 12, paddingVertical: 4, borderWidth: 1, borderColor: "#e2e8f0" },
  option: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: "#f1f5f9" },
  optionText: { fontSize: 13, color: "#334155" },
});
