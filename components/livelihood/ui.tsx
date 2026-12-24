import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { UI } from "@/components/ui/kit";

export type ToastTone = "success" | "error" | "info";

export function useTransientToast() {
  const [toast, setToast] = useState<{ message: string; tone: ToastTone } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notify = useCallback((message: string, tone: ToastTone = "info") => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ message, tone });
    timer.current = setTimeout(() => setToast(null), 3600);
  }, []);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return { toast, notify, clear: () => setToast(null) };
}

export function ToastBanner({
  toast,
  onClose,
}: {
  toast: { message: string; tone: ToastTone } | null;
  onClose?: () => void;
}) {
  if (!toast) return null;
  const tone =
    toast.tone === "success"
      ? { bg: "#ecfdf5", fg: "#047857", icon: "check-circle" }
      : toast.tone === "error"
        ? { bg: "#fef2f2", fg: "#b91c1c", icon: "error" }
        : { bg: "#eff6ff", fg: "#1d4ed8", icon: "info" };
  return (
    <View style={[styles.toast, { backgroundColor: tone.bg, borderColor: `${tone.fg}33` }]}>
      <MaterialIcons name={tone.icon as never} size={18} color={tone.fg} />
      <Text style={{ flex: 1, color: tone.fg, fontSize: 13, fontWeight: "600" }}>{toast.message}</Text>
      {onClose ? (
        <TouchableOpacity onPress={onClose} hitSlop={8}>
          <MaterialIcons name="close" size={16} color={tone.fg} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

type PillVariant = "primary" | "secondary" | "neutral" | "danger" | "soft" | "ghost";

/** Mobile footer layout matching web ModalActions: primary on top, cancel below, full width. */
export function ModalFooter({ children }: { children: React.ReactNode }) {
  return <View style={styles.modalFooter}>{children}</View>;
}

export function PillButton({
  label,
  icon,
  onPress,
  variant = "primary",
  disabled,
  loading,
  small,
  style,
}: {
  label: string;
  icon?: string;
  onPress: () => void;
  variant?: PillVariant;
  disabled?: boolean;
  loading?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const palette: Record<PillVariant, { bg: string; fg: string; border: string }> = {
    primary: { bg: UI.primary, fg: "#ffffff", border: UI.primary },
    secondary: { bg: "#ffffff", fg: UI.text, border: "#cbd5e1" },
    neutral: { bg: "#eef2f6", fg: UI.text, border: "#dde5e2" },
    danger: { bg: "#ffffff", fg: "#b91c1c", border: "#fecaca" },
    soft: { bg: "#e6f2ef", fg: UI.primary, border: "#cfe5df" },
    ghost: { bg: "transparent", fg: UI.primary, border: "transparent" },
  };
  const colors = palette[variant];
  return (
    <TouchableOpacity
      activeOpacity={0.78}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.pill,
        small && styles.pillSmall,
        { backgroundColor: colors.bg, borderColor: colors.border },
        (disabled || loading) && { opacity: 0.5 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.fg} />
      ) : icon ? (
        <MaterialIcons name={icon as never} size={small ? 15 : 17} color={colors.fg} />
      ) : null}
      <Text style={{ color: colors.fg, fontSize: small ? 12 : 13, fontWeight: "700" }}>{label}</Text>
    </TouchableOpacity>
  );
}

export function IconButton({
  icon,
  onPress,
  color = "#64748b",
  backgroundColor,
  size = 18,
  disabled,
  accessibilityLabel,
}: {
  icon: string;
  onPress: () => void;
  color?: string;
  backgroundColor?: string;
  size?: number;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      hitSlop={6}
      style={[
        styles.iconButton,
        backgroundColor ? { backgroundColor } : null,
        disabled && { opacity: 0.4 },
      ]}
    >
      <MaterialIcons name={icon as never} size={size} color={color} />
    </TouchableOpacity>
  );
}

export function Tag({
  label,
  bg = "#f1f5f9",
  color = "#475569",
  tiny,
}: {
  label: string;
  bg?: string;
  color?: string;
  tiny?: boolean;
}) {
  return (
    <View style={[styles.tag, { backgroundColor: bg }, tiny && styles.tagTiny]}>
      <Text style={{ color, fontSize: tiny ? 9 : 10, fontWeight: "800", letterSpacing: 0.5 }}>
        {label.toUpperCase()}
      </Text>
    </View>
  );
}

export function SectionCard({
  title,
  icon,
  action,
  children,
  style,
}: {
  title?: string;
  icon?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.sectionCard, style]}>
      {title ? (
        <View style={styles.sectionHeader}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 7, flex: 1, minWidth: 0 }}>
            {icon ? <MaterialIcons name={icon as never} size={19} color={UI.primary} /> : null}
            <Text style={styles.sectionTitle}>{title}</Text>
          </View>
          {action}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function FieldLabel({ label, required }: { label: string; required?: boolean }) {
  return (
    <Text style={styles.fieldLabel}>
      {label}
      {required ? <Text style={{ color: "#dc2626" }}> *</Text> : null}
    </Text>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <View style={styles.errorBox}>
      <MaterialIcons name="error-outline" size={16} color="#b91c1c" />
      <Text style={{ flex: 1, color: "#b91c1c", fontSize: 12, fontWeight: "600" }}>{message}</Text>
    </View>
  );
}

export function EmptyHint({ icon = "inbox", text }: { icon?: string; text: string }) {
  return (
    <View style={styles.emptyHint}>
      <MaterialIcons name={icon as never} size={32} color="#cbd5e1" />
      <Text style={{ color: UI.muted, fontSize: 13, textAlign: "center", lineHeight: 19 }}>{text}</Text>
    </View>
  );
}

export const livelihoodStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background },
  content: { padding: 16, paddingBottom: 36 },
  backLink: { flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 10 },
  backText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.7, color: UI.primary },
  row: { flexDirection: "row", alignItems: "center" },
  metaText: { fontSize: 12, color: UI.muted },
  input: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 10,
    backgroundColor: "#ffffff",
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: UI.text,
  },
});

const styles = StyleSheet.create({
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 10,
  },
  pill: {
    minHeight: 38,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  pillSmall: { minHeight: 32, paddingHorizontal: 11, paddingVertical: 6 },
  modalFooter: { flexDirection: "column-reverse", alignItems: "stretch", gap: 8 },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  tag: { alignSelf: "flex-start", borderRadius: 5, paddingHorizontal: 7, paddingVertical: 3 },
  tagTiny: { paddingHorizontal: 6, paddingVertical: 2 },
  sectionCard: {
    backgroundColor: "#ffffff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 16,
    marginBottom: 20,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 15, fontWeight: "800", color: UI.text, flex: 1 },
  fieldLabel: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.5,
    color: "#475569",
    marginBottom: 6,
    textTransform: "uppercase",
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    backgroundColor: "#fef2f2",
    borderWidth: 1,
    borderColor: "#fecaca",
    borderRadius: 8,
    padding: 9,
    marginBottom: 10,
  },
  emptyHint: { alignItems: "center", gap: 8, paddingVertical: 22, paddingHorizontal: 12 },
});
