import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { WebSelectField, WebTextField } from "@/components/ui/FormFields";
import type { LivelihoodField } from "@/lib/services/livelihood";

export function DynamicFields({
  fields,
  values,
  onChange,
}: {
  fields: LivelihoodField[];
  values: Record<string, unknown>;
  onChange: (name: string, value: string) => void;
}) {
  if (!fields?.length) {
    return <Text style={styles.noFields}>No additional details are configured for this activity type.</Text>;
  }
  return (
    <View>
      {fields.map((field) => {
        const raw = values?.[field.name];
        const value = raw === null || raw === undefined ? "" : String(raw);
        const label = `${field.label}${field.unit && field.type !== "select" ? ` (${field.unit})` : ""}`;
        if (field.type === "select") {
          return (
            <WebSelectField
              key={field.name}
              label={label}
              value={value}
              options={(field.options || []).map((option) => ({ label: option, value: option }))}
              onChange={(next) => onChange(field.name, next)}
              placeholder={`Select ${field.label.toLowerCase()}`}
              compact
            />
          );
        }
        return (
          <WebTextField
            key={field.name}
            label={label}
            value={value}
            onChangeText={(next) => onChange(field.name, next)}
            placeholder={field.type === "number" ? "0" : `Enter ${field.label.toLowerCase()}`}
            keyboardType={field.type === "number" ? "decimal-pad" : "default"}
            multiline={field.type === "textarea"}
            compact
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  noFields: { fontSize: 12, color: "#64748b", fontStyle: "italic" },
});
