import { AppColors } from "@/constants/appTheme";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TouchableOpacity,
  View,
  ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export const UI = {
  primary: AppColors.primary,
  primarySoft: "#e6f2ef",
  background: AppColors.surface,
  card: "#ffffff",
  text: "#191c1d",
  muted: "#64748b",
  border: "#e2e8f0",
  danger: "#ba1a1a",
  dangerSoft: "#fef2f2",
  warning: "#b45309",
  warningSoft: "#fef3c7",
  success: "#047857",
  successSoft: "#d1fae5",
  radius: 14,
};

export function PageHeader({
  title,
  subtitle,
  onBack,
  right,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: React.ReactNode;
}) {
  return (
    <View style={styles.pageHeader}>
      {onBack ? (
        <TouchableOpacity onPress={onBack} style={styles.backButton} hitSlop={8}>
          <MaterialIcons name="arrow-back" size={22} color={UI.text} />
        </TouchableOpacity>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={styles.pageTitle}>{title}</Text>
        {subtitle ? <Text style={styles.pageSubtitle}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

export function Card({
  children,
  style,
  onPress,
}: {
  children: React.ReactNode;
  style?: ViewStyle | ViewStyle[];
  onPress?: () => void;
}) {
  const content = <View style={[styles.card, style]}>{children}</View>;
  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.72 : 1 })}>
      {content}
    </Pressable>
  );
}

export function Button({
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
  variant?: "primary" | "secondary" | "danger" | "ghost";
  icon?: string;
  loading?: boolean;
  disabled?: boolean;
  compact?: boolean;
  style?: ViewStyle;
}) {
  const palette = {
    primary: { bg: UI.primary, fg: "#fff", border: UI.primary },
    secondary: { bg: "#fff", fg: UI.primary, border: UI.primary },
    danger: { bg: UI.danger, fg: "#fff", border: UI.danger },
    ghost: { bg: "transparent", fg: UI.primary, border: "transparent" },
  }[variant];
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.button,
        compact && styles.buttonCompact,
        { backgroundColor: palette.bg, borderColor: palette.border },
        (disabled || loading) && { opacity: 0.5 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.fg} />
      ) : icon ? (
        <MaterialIcons name={icon as never} size={compact ? 16 : 18} color={palette.fg} />
      ) : null}
      <Text style={[styles.buttonText, compact && { fontSize: 13 }, { color: palette.fg }]}>
        {title}
      </Text>
    </TouchableOpacity>
  );
}

export function TextField({
  label,
  error,
  hint,
  multiline,
  ...props
}: TextInputProps & { label?: string; error?: string | null; hint?: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TextInput
        placeholderTextColor="#94a3b8"
        multiline={multiline}
        {...props}
        style={[
          styles.input,
          multiline && { minHeight: 92, textAlignVertical: "top", paddingTop: 12 },
          error ? { borderColor: UI.danger } : null,
          props.style,
        ]}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      {!error && hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export interface Option {
  label: string;
  value: string;
  description?: string;
}

export function SelectField({
  label,
  value,
  options,
  onChange,
  placeholder = "Select an option",
  error,
  disabled,
  searchable = false,
}: {
  label?: string;
  value?: string | null;
  options: Option[];
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string | null;
  disabled?: boolean;
  searchable?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const selected = options.find((option) => option.value === value);
  const filtered = useMemo(
    () =>
      options.filter((option) =>
        `${option.label} ${option.description || ""}`
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
      ),
    [options, search],
  );

  return (
    <View style={{ marginBottom: 14 }}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TouchableOpacity
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={[styles.input, styles.selectRow, disabled && { opacity: 0.55 }, error && { borderColor: UI.danger }]}
      >
        <Text style={{ flex: 1, color: selected ? UI.text : "#94a3b8", fontSize: 15 }}>
          {selected?.label || placeholder}
        </Text>
        <MaterialIcons name="expand-more" size={22} color={UI.muted} />
      </TouchableOpacity>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.modalRoot}
        >
          <Pressable style={styles.overlay} onPress={() => setOpen(false)} />
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>{label || placeholder}</Text>
            {searchable || options.length > 8 ? (
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search..."
                placeholderTextColor="#94a3b8"
                style={[styles.input, { marginBottom: 10 }]}
              />
            ) : null}
            <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 420 }}>
              {filtered.map((option) => (
                <TouchableOpacity
                  key={option.value}
                  style={styles.optionRow}
                  onPress={() => {
                    onChange(option.value);
                    setOpen(false);
                    setSearch("");
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.optionText, option.value === value && { color: UI.primary, fontWeight: "700" }]}>
                      {option.label}
                    </Text>
                    {option.description ? <Text style={styles.hint}>{option.description}</Text> : null}
                  </View>
                  {option.value === value ? (
                    <MaterialIcons name="check" size={20} color={UI.primary} />
                  ) : null}
                </TouchableOpacity>
              ))}
              {!filtered.length ? <Text style={styles.hint}>No matching options.</Text> : null}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

export function SegmentedControl({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.segmentWrap}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <TouchableOpacity
            key={option.value}
            onPress={() => onChange(option.value)}
            style={[styles.segment, active && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, active && { color: "#fff" }]}>{option.label}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

export function Badge({
  label,
  tone = "slate",
}: {
  label: string;
  tone?: "green" | "amber" | "red" | "blue" | "slate" | "violet";
}) {
  const tones = {
    green: [UI.successSoft, UI.success],
    amber: [UI.warningSoft, UI.warning],
    red: [UI.dangerSoft, UI.danger],
    blue: ["#dbeafe", "#1d4ed8"],
    slate: ["#e2e8f0", "#475569"],
    violet: ["#ede9fe", "#6d28d9"],
  } as const;
  const [bg, fg] = tones[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.badgeText, { color: fg }]}>{label}</Text>
    </View>
  );
}

export function statusTone(status?: string | null): "green" | "amber" | "red" | "blue" | "slate" {
  const value = String(status || "").toUpperCase();
  if (["COMPLETED", "APPROVED", "VERIFIED", "REIMBURSED", "ACTIVE", "PRESENT"].includes(value)) return "green";
  if (["PENDING", "IN PROGRESS", "REVERTED", "HALF_DAY"].includes(value)) return "amber";
  if (["REJECTED", "BLOCKED", "CANCELLED", "ABSENT", "INACTIVE"].includes(value)) return "red";
  return "slate";
}

export function InfoRow({ label, value }: { label: string; value?: React.ReactNode }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value ?? "—"}</Text>
    </View>
  );
}

export function EmptyState({
  icon = "inbox",
  title,
  message,
  action,
}: {
  icon?: string;
  title: string;
  message?: string;
  action?: React.ReactNode;
}) {
  return (
    <View style={styles.empty}>
      <MaterialIcons name={icon as never} size={36} color="#94a3b8" />
      <Text style={styles.emptyTitle}>{title}</Text>
      {message ? <Text style={styles.emptyMessage}>{message}</Text> : null}
      {action ? <View style={{ marginTop: 12 }}>{action}</View> : null}
    </View>
  );
}

export function LoadingState({ label = "Loading..." }: { label?: string }) {
  return (
    <View style={styles.empty}>
      <ActivityIndicator color={UI.primary} />
      <Text style={[styles.emptyMessage, { marginTop: 8 }]}>{label}</Text>
    </View>
  );
}

export function ErrorNotice({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={styles.errorBox}>
      <MaterialIcons name="error-outline" size={18} color={UI.danger} />
      <Text style={{ flex: 1, color: UI.danger, fontSize: 13 }}>{message}</Text>
      {onRetry ? (
        <TouchableOpacity onPress={onRetry}>
          <Text style={{ color: UI.danger, fontWeight: "700", fontSize: 13 }}>Retry</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function Sheet({
  visible,
  title,
  onClose,
  children,
  footer,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [footerHeight, setFooterHeight] = useState(0);

  useEffect(() => {
    if (!visible) {
      setShowBackToTop(false);
      return;
    }
    setShowBackToTop(false);
    const frame = requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    });
    return () => cancelAnimationFrame(frame);
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.modalRoot}
      >
        <Pressable style={styles.overlay} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 14) }]}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <TouchableOpacity onPress={onClose} hitSlop={10}>
              <MaterialIcons name="close" size={22} color={UI.muted} />
            </TouchableOpacity>
          </View>
          <ScrollView
            ref={scrollRef}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 8 }}
            scrollEventThrottle={16}
            onScroll={(event) => {
              setShowBackToTop(event.nativeEvent.contentOffset.y > 220);
            }}
          >
            {children}
          </ScrollView>
          {showBackToTop ? (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => {
                scrollRef.current?.scrollTo({ y: 0, animated: true });
                setShowBackToTop(false);
              }}
              style={[styles.sheetBackToTop, { bottom: footer ? footerHeight + 10 : 12 }]}
              accessibilityLabel="Back to top"
            >
              <MaterialIcons name="keyboard-arrow-up" size={16} color={UI.text} />
              <Text style={styles.sheetBackToTopText}>Back to top</Text>
            </TouchableOpacity>
          ) : null}
          {footer ? (
            <View
              onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)}
              style={styles.sheetFooter}
            >
              {footer}
            </View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Scrollable page used by stack screens that live outside the tab shell. */
export function StackScreen({
  title,
  subtitle,
  onBack,
  right,
  children,
  refreshing,
  onRefresh,
  scroll = true,
  footer,
  overlay,
  inShell = false,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: React.ReactNode;
  children: React.ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  scroll?: boolean;
  footer?: React.ReactNode;
  /** Fixed layer rendered above the scroll content (e.g. a toast). */
  overlay?: React.ReactNode;
  /** True when the screen is already wrapped by AppShell (header + safe area). */
  inShell?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const header = (
    <View style={{ paddingHorizontal: 16, paddingTop: inShell ? 0 : Math.max(insets.top, 12), backgroundColor: UI.background }}>
      <PageHeader title={title} subtitle={subtitle} onBack={onBack} right={right} />
    </View>
  );
  if (!scroll) {
    return (
      <View style={{ flex: 1, backgroundColor: UI.background }}>
        {header}
        <View style={{ flex: 1 }}>{children}</View>
        {footer}
        {overlay}
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: UI.background }}>
      {header}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, paddingBottom: inShell ? 24 : Math.max(insets.bottom, 24) + 24 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh ? (
            <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} colors={[UI.primary]} />
          ) : undefined
        }
      >
        {children}
      </ScrollView>
      {footer}
      {overlay}
    </View>
  );
}

const styles = StyleSheet.create({
  pageHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 14 },
  backButton: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: "#fff", alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: UI.border,
  },
  pageTitle: { fontSize: 23, fontWeight: "800", color: UI.text, letterSpacing: -0.3 },
  pageSubtitle: { fontSize: 13, color: UI.muted, marginTop: 3, lineHeight: 18 },
  card: {
    backgroundColor: UI.card, borderRadius: UI.radius, padding: 16, borderWidth: 1, borderColor: "#e8edf2",
    shadowColor: "#0f172a", shadowOpacity: 0.04, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1,
    marginBottom: 12,
  },
  button: {
    minHeight: 46, borderRadius: 11, paddingHorizontal: 16, flexDirection: "row", alignItems: "center",
    justifyContent: "center", gap: 7, borderWidth: 1,
  },
  buttonCompact: { minHeight: 36, paddingHorizontal: 12, borderRadius: 9 },
  buttonText: { fontSize: 14, fontWeight: "700" },
  label: { fontSize: 12.5, fontWeight: "700", color: "#334155", marginBottom: 6 },
  input: {
    minHeight: 46, borderWidth: 1, borderColor: "#dbe3ea", borderRadius: 10, backgroundColor: "#fff",
    paddingHorizontal: 12, fontSize: 15, color: UI.text,
  },
  selectRow: { flexDirection: "row", alignItems: "center" },
  errorText: { color: UI.danger, fontSize: 12, marginTop: 5 },
  hint: { color: UI.muted, fontSize: 12, marginTop: 4, lineHeight: 17 },
  modalRoot: { flex: 1, justifyContent: "flex-end" },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(15,23,42,0.45)" },
  sheet: {
    backgroundColor: "#fff", borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 18, paddingTop: 8,
    maxHeight: "88%",
  },
  sheetHandle: { width: 42, height: 4, borderRadius: 2, backgroundColor: "#cbd5e1", alignSelf: "center", marginBottom: 10 },
  sheetHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  sheetTitle: { fontSize: 18, fontWeight: "800", color: UI.text, flex: 1 },
  sheetFooter: { flexDirection: "row", gap: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: "#eef2f6" },
  sheetBackToTop: {
    position: "absolute",
    right: 18,
    zIndex: 20,
    elevation: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#dbe4e1",
    backgroundColor: "rgba(255,255,255,0.96)",
    paddingHorizontal: 11,
    paddingVertical: 7,
    shadowColor: "#000",
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  sheetBackToTopText: {
    fontSize: 10.5,
    fontWeight: "800",
    color: UI.text,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  optionRow: { flexDirection: "row", alignItems: "center", paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: "#f1f5f9" },
  optionText: { fontSize: 15, color: UI.text },
  segmentWrap: { gap: 8, paddingBottom: 12 },
  segment: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: "#fff", borderWidth: 1, borderColor: UI.border,
  },
  segmentActive: { backgroundColor: UI.primary, borderColor: UI.primary },
  segmentText: { fontSize: 13, fontWeight: "700", color: "#475569" },
  badge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, alignSelf: "flex-start" },
  badgeText: { fontSize: 11, fontWeight: "800", letterSpacing: 0.2 },
  infoRow: { flexDirection: "row", gap: 12, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: "#f1f5f9" },
  infoLabel: { width: 112, fontSize: 12.5, color: UI.muted, fontWeight: "600" },
  infoValue: { flex: 1, fontSize: 14, color: UI.text, fontWeight: "500" },
  empty: { alignItems: "center", paddingVertical: 36, paddingHorizontal: 20 },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: "#334155", marginTop: 8, textAlign: "center" },
  emptyMessage: { fontSize: 13, color: UI.muted, marginTop: 5, textAlign: "center", lineHeight: 19 },
  errorBox: {
    flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: UI.dangerSoft, borderRadius: 10,
    padding: 12, marginBottom: 12, borderWidth: 1, borderColor: "#fecaca",
  },
});

export const kitStyles = styles;
