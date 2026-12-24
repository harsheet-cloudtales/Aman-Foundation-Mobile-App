import React from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

export type ModalFooterVariant =
  | "primary"
  | "success"
  | "danger"
  | "warningDark"
  | "outline";

const PALETTE: Record<
  ModalFooterVariant,
  { bg: string; fg: string; border: string }
> = {
  primary: { bg: "#006857", fg: "#ffffff", border: "#006857" },
  success: { bg: "#059669", fg: "#ffffff", border: "#059669" },
  danger: { bg: "#e11d48", fg: "#ffffff", border: "#e11d48" },
  warningDark: { bg: "#d97706", fg: "#ffffff", border: "#d97706" },
  outline: { bg: "#ffffff", fg: "#191c1d", border: "#bccac4" },
};

/**
 * Standard modal footer used across the app: primary action on top, secondary
 * action below, both full width so labels never collapse on narrow screens.
 */
export function ModalFooterButtons({
  primaryTitle,
  onPrimary,
  primaryVariant = "primary",
  primaryLoading = false,
  primaryDisabled = false,
  secondaryTitle = "Cancel",
  onSecondary,
  secondaryLoading = false,
}: {
  primaryTitle: string;
  onPrimary: () => void;
  primaryVariant?: ModalFooterVariant;
  primaryLoading?: boolean;
  primaryDisabled?: boolean;
  secondaryTitle?: string | null;
  onSecondary: () => void;
  secondaryLoading?: boolean;
}) {
  const palette = PALETTE[primaryVariant];
  const primaryDisabledState = primaryDisabled || primaryLoading;

  return (
    <View style={styles.root}>
      <TouchableOpacity
        activeOpacity={0.8}
        disabled={primaryDisabledState}
        onPress={onPrimary}
        style={[
          styles.button,
          {
            backgroundColor: palette.bg,
            borderColor: palette.border,
          },
          primaryDisabledState && { opacity: 0.55 },
        ]}
      >
        {primaryLoading ? (
          <ActivityIndicator size="small" color={palette.fg} />
        ) : null}
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
          style={[styles.text, { color: palette.fg }]}
        >
          {primaryTitle}
        </Text>
      </TouchableOpacity>

      {secondaryTitle ? (
        <TouchableOpacity
          activeOpacity={0.8}
          disabled={secondaryLoading}
          onPress={onSecondary}
          style={[styles.button, styles.secondary]}
        >
          {secondaryLoading ? (
            <ActivityIndicator size="small" color="#191c1d" />
          ) : null}
          <Text style={[styles.text, { color: "#191c1d" }]}>
            {secondaryTitle}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: "100%", gap: 8 },
  button: {
    width: "100%",
    minHeight: 40,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  secondary: {
    backgroundColor: "#ffffff",
    borderColor: "#bccac4",
  },
  text: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    textAlign: "center",
  },
});
