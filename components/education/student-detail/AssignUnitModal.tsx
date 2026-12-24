import { ErrorNotice } from "@/components/ui/kit";
import { WebModal } from "@/components/ui/WebModal";
import type { DirectoryUnit } from "@/lib/education/students";
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { EDU } from "../educationTheme";

/** Manage School Assignment / Manage Centre Assignment modal from web. */
export function AssignUnitModal({
  visible,
  kind,
  currentUnitId,
  currentUnitName,
  units,
  onClose,
  onAssign,
}: {
  visible: boolean;
  kind: "school" | "after-school";
  currentUnitId?: string | null;
  currentUnitName?: string | null;
  units: DirectoryUnit[];
  onClose: () => void;
  onAssign: (unitId: string | null) => Promise<void>;
}) {
  const isAfterSchool = kind === "after-school";
  const [savingId, setSavingId] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setSavingId(undefined);
    setError(null);
  }, [visible]);

  const assign = async (unitId: string | null) => {
    if (savingId !== undefined) return;
    setSavingId(unitId ?? "__none__");
    setError(null);
    try {
      await onAssign(unitId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update assignment");
    } finally {
      setSavingId(undefined);
    }
  };

  return (
    <WebModal
      visible={visible}
      title={isAfterSchool ? "Manage Centre Assignment" : "Manage School Assignment"}
      onClose={onClose}
    >
      {error ? (
        <View style={{ marginBottom: 12 }}>
          <ErrorNotice message={error} />
        </View>
      ) : null}
      <Text style={styles.currentText}>
        Currently assigned:{" "}
        <Text style={styles.currentStrong}>{currentUnitName || "None"}</Text>
      </Text>

      <View style={{ gap: 8 }}>
        <TouchableOpacity
          activeOpacity={0.75}
          disabled={savingId !== undefined}
          onPress={() => void assign(null)}
          style={[
            styles.option,
            !currentUnitId && styles.optionActive,
            savingId !== undefined && { opacity: 0.6 },
          ]}
        >
          <Text
            style={[
              styles.optionTitle,
              !currentUnitId && styles.optionTitleActive,
            ]}
          >
            {isAfterSchool ? "Unassign (No Centre)" : "Unassign (No School)"}
          </Text>
        </TouchableOpacity>

        {units.map((unit) => {
          const active = currentUnitId === unit.id;
          return (
            <TouchableOpacity
              key={unit.id}
              activeOpacity={0.75}
              disabled={savingId !== undefined}
              onPress={() => void assign(unit.id)}
              style={[
                styles.option,
                active && styles.optionActive,
                savingId !== undefined && { opacity: 0.6 },
              ]}
            >
              <View style={styles.optionRow}>
                <Text
                  style={[styles.optionTitle, active && styles.optionTitleActive]}
                >
                  {unit.name}
                </Text>
                {unit.location ? (
                  <Text style={styles.optionMeta}>{unit.location}</Text>
                ) : null}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </WebModal>
  );
}

const styles = StyleSheet.create({
  currentText: {
    fontSize: 14,
    lineHeight: 20,
    color: EDU.onSurfaceVariant,
    marginBottom: 16,
  },
  currentStrong: { fontWeight: "700", color: EDU.onSurface },
  option: {
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    borderRadius: 16,
    padding: 12,
    backgroundColor: EDU.surfaceContainerLowest,
  },
  optionActive: {
    borderColor: EDU.primary,
    backgroundColor: "rgba(0,104,87,0.1)",
  },
  optionRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  optionTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: EDU.onSurface,
  },
  optionTitleActive: { color: EDU.primary },
  optionMeta: { fontSize: 12, color: EDU.onSurfaceVariant },
});
