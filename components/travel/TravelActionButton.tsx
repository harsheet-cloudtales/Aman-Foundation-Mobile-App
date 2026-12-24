import { MaterialIcons } from "@expo/vector-icons";
import React from "react";
import {
  ActivityIndicator,
  type StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  type ViewStyle,
} from "react-native";

export type TravelActionVariant =
  | "primary"
  | "success"
  | "danger"
  | "warning"
  | "warningDark"
  | "info"
  | "outline";

const PALETTE: Record<
  TravelActionVariant,
  { bg: string; fg: string; border: string }
> = {
  primary: { bg: "#006857", fg: "#ffffff", border: "#006857" },
  success: { bg: "#059669", fg: "#ffffff", border: "#059669" },
  danger: { bg: "#e11d48", fg: "#ffffff", border: "#e11d48" },
  warning: { bg: "#f59e0b", fg: "#ffffff", border: "#f59e0b" },
  warningDark: { bg: "#d97706", fg: "#ffffff", border: "#d97706" },
  info: { bg: "#2563eb", fg: "#ffffff", border: "#2563eb" },
  outline: { bg: "#ffffff", fg: "#191c1d", border: "#bccac4" },
};

/** Colour-coded button matching the web travel pages' action buttons. */
export function TravelActionButton({
  title,
  onPress,
  variant = "primary",
  icon,
  loading = false,
  disabled = false,
  uppercase = false,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: TravelActionVariant;
  icon?: string;
  loading?: boolean;
  disabled?: boolean;
  uppercase?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const palette = PALETTE[variant];
  const isDisabled = disabled || loading;

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      disabled={isDisabled}
      onPress={onPress}
      style={[
        styles.button,
        { backgroundColor: palette.bg, borderColor: palette.border },
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.fg} />
      ) : icon ? (
        <MaterialIcons name={icon as never} size={uppercase ? 14 : 16} color={palette.fg} />
      ) : null}
      <Text
        style={[
          styles.text,
          uppercase && styles.textUppercase,
          { color: palette.fg },
        ]}
      >
        {title}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 38,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  disabled: { opacity: 0.55 },
  text: { fontSize: 13, fontWeight: "700" },
  textUppercase: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
});
