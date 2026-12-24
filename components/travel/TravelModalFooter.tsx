import {
  TravelActionButton,
  type TravelActionVariant,
} from "@/components/travel/TravelActionButton";
import React from "react";
import { StyleSheet, View } from "react-native";

/**
 * Fixed modal footer. Mirrors the web modal's mobile layout: primary action
 * first (full width), Cancel beneath it.
 */
export function TravelModalFooter({
  onCancel,
  onSubmit,
  submitTitle,
  variant = "primary",
  loading = false,
  disabled = false,
  submitIcon,
}: {
  onCancel: () => void;
  onSubmit: () => void;
  submitTitle: string;
  variant?: TravelActionVariant;
  loading?: boolean;
  disabled?: boolean;
  submitIcon?: string;
}) {
  return (
    <View style={styles.footer}>
      <TravelActionButton
        title={submitTitle}
        variant={variant}
        icon={submitIcon}
        uppercase
        loading={loading}
        disabled={disabled}
        onPress={onSubmit}
        style={styles.button}
      />
      <TravelActionButton
        title="Cancel"
        variant="outline"
        uppercase
        onPress={onCancel}
        style={styles.button}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: "column", gap: 8 },
  button: { width: "100%", minHeight: 40, borderRadius: 999 },
});
