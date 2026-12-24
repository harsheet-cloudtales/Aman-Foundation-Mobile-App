import { MaterialIcons } from "@expo/vector-icons";
import React from "react";
import {
  ActivityIndicator,
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from "react-native";

// Design tokens copied from the web app (globals.css / Tailwind palette).
export const OBS = {
  primary: "#006857",
  primaryContainer: "#00846e",
  onSurface: "#191c1d",
  onSurfaceVariant: "#3d4945",
  outlineVariant: "#bccac4",
  surface: "#f8f9fa",
  surfaceContainerLowest: "#ffffff",
  surfaceContainerLow: "#f3f4f5",
  surfaceContainer: "#edeeef",
  surfaceContainerHigh: "#e7e8e9",
  surfaceContainerHighest: "#e1e3e4",
  error: "#ba1a1a",
  outline: "#bccac4",
};

type ActionVariant = "primary" | "neutral" | "outline" | "danger" | "ghost";

export function ActionButton({
  title,
  onPress,
  variant = "primary",
  icon,
  loading,
  disabled,
  compact,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: ActionVariant;
  icon?: React.ComponentProps<typeof MaterialIcons>["name"];
  loading?: boolean;
  disabled?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const palette: Record<ActionVariant, { bg: string; fg: string; border: string }> = {
    primary: { bg: OBS.primary, fg: "#ffffff", border: OBS.primary },
    neutral: {
      bg: OBS.surfaceContainer,
      fg: OBS.onSurface,
      border: "rgba(188,202,196,0.25)",
    },
    outline: {
      bg: OBS.surfaceContainerLowest,
      fg: OBS.primary,
      border: OBS.outlineVariant,
    },
    danger: { bg: OBS.error, fg: "#ffffff", border: OBS.error },
    ghost: { bg: "transparent", fg: OBS.primary, border: "transparent" },
  };
  const colors = palette[variant];
  const isDisabled = Boolean(disabled || loading);

  return (
    <TouchableOpacity
      activeOpacity={0.78}
      disabled={isDisabled}
      onPress={onPress}
      style={[
        styles.actionButton,
        compact && styles.actionButtonCompact,
        { backgroundColor: colors.bg, borderColor: colors.border },
        isDisabled && { opacity: 0.5 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.fg} />
      ) : icon ? (
        <MaterialIcons name={icon} size={compact ? 16 : 18} color={colors.fg} />
      ) : null}
      <Text
        numberOfLines={1}
        style={[
          styles.actionButtonText,
          compact && { fontSize: 12.5 },
          { color: colors.fg },
        ]}
      >
        {title}
      </Text>
    </TouchableOpacity>
  );
}

export function TextAction({
  label,
  onPress,
  disabled,
  tone = "muted",
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: "primary" | "muted" | "danger";
}) {
  const color = tone === "primary" ? OBS.primary : tone === "danger" ? OBS.error : OBS.onSurfaceVariant;
  return (
    <TouchableOpacity
      activeOpacity={0.65}
      disabled={disabled}
      onPress={onPress}
      hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
      style={disabled && { opacity: 0.4 }}
    >
      <Text style={[styles.textAction, { color }]}>{label}</Text>
    </TouchableOpacity>
  );
}

export function CardShell({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.cardShell, style]}>{children}</View>;
}

export function ExpandToggle({
  expanded,
  label,
  onPress,
}: {
  expanded: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity activeOpacity={0.7} onPress={onPress} style={styles.expandToggle}>
      <Text style={styles.expandToggleText}>{expanded ? "Hide" : "View"} {label.replace(/^View /, "")}</Text>
      <MaterialIcons
        name={expanded ? "expand-less" : "expand-more"}
        size={18}
        color={OBS.primary}
      />
    </TouchableOpacity>
  );
}

export function InlineConfirmCard({
  message,
  confirmText = "Delete",
  cancelText = "Cancel",
  loading,
  onConfirm,
  onCancel,
}: {
  message: string;
  confirmText?: string;
  cancelText?: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <View style={styles.confirmCard}>
      <View style={styles.confirmIcon}>
        <MaterialIcons name="warning" size={28} color="#e11d48" />
      </View>
      <Text style={styles.confirmMessage}>{message}</Text>
      <View style={styles.confirmButtons}>
        <ActionButton
          title={loading ? "Deleting..." : confirmText}
          onPress={onConfirm}
          variant="danger"
          loading={loading}
          disabled={loading}
        />
        <ActionButton
          title={cancelText}
          onPress={onCancel}
          variant="outline"
          disabled={loading}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  actionButton: {
    minHeight: 40,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  actionButtonCompact: {
    minHeight: 34,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  actionButtonText: { fontSize: 13.5, fontWeight: "600" },
  textAction: { fontSize: 12.5, fontWeight: "600" },
  cardShell: {
    backgroundColor: OBS.surfaceContainerLowest,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: OBS.surfaceContainerHighest,
    padding: 16,
    marginBottom: 12,
    shadowColor: "#000000",
    shadowOpacity: 0.045,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  expandToggle: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    marginTop: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: OBS.surfaceContainerHigh,
    backgroundColor: "rgba(243,244,245,0.55)",
    paddingLeft: 10,
    paddingRight: 4,
    paddingVertical: 6,
  },
  expandToggleText: { fontSize: 12, fontWeight: "600", color: OBS.primary },
  confirmCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: OBS.surfaceContainerHigh,
    backgroundColor: OBS.surfaceContainerLowest,
    padding: 20,
    alignItems: "center",
    gap: 14,
  },
  confirmIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(244,63,94,0.1)",
  },
  confirmMessage: {
    fontSize: 13,
    lineHeight: 19,
    color: OBS.onSurfaceVariant,
    textAlign: "center",
  },
  confirmButtons: { alignSelf: "stretch", gap: 8, marginTop: 2 },
});
