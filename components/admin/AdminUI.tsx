import { MaterialIcons } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ADMIN, PILL_TONES, type PillTone } from "./theme";

type IconName = React.ComponentProps<typeof MaterialIcons>["name"];

export function AdminButton({
  title,
  onPress,
  icon,
  variant = "primary",
  loading,
  disabled,
  compact,
  style,
}: {
  title: string;
  onPress: () => void;
  icon?: IconName;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "outline";
  loading?: boolean;
  disabled?: boolean;
  compact?: boolean;
  style?: object;
}) {
  const palette = {
    primary: { bg: ADMIN.primary, border: ADMIN.primary, fg: "#ffffff" },
    secondary: { bg: ADMIN.surface, border: ADMIN.borderStrong, fg: ADMIN.textSoft },
    outline: { bg: "transparent", border: ADMIN.borderStrong, fg: ADMIN.textSoft },
    ghost: { bg: "transparent", border: "transparent", fg: ADMIN.muted },
    danger: { bg: "rgba(244,63,94,0.14)", border: "rgba(244,63,94,0.3)", fg: ADMIN.rose },
  }[variant];
  return (
    <TouchableOpacity
      activeOpacity={0.78}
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
        <MaterialIcons name={icon} size={compact ? 14 : 16} color={palette.fg} />
      ) : null}
      <Text style={[styles.buttonText, compact && { fontSize: 10.5 }, { color: palette.fg }]}>
        {title}
      </Text>
    </TouchableOpacity>
  );
}

export function AdminPill({
  label,
  icon,
  tone = "slate",
  onPress,
  disabled,
  loading,
  active,
}: {
  label: string;
  icon?: IconName;
  tone?: PillTone;
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  active?: boolean;
}) {
  const palette = PILL_TONES[tone];
  const filled = Boolean(active && onPress);
  const foreground = filled ? "#ffffff" : palette.fg;
  const content = (
    <>
      {loading ? (
        <ActivityIndicator size="small" color={foreground} />
      ) : icon ? (
        <MaterialIcons name={icon} size={13} color={foreground} />
      ) : null}
      <Text style={[styles.pillText, { color: foreground }]}>{label}</Text>
    </>
  );
  if (!onPress) {
    return (
      <View style={[styles.pill, { backgroundColor: palette.bg, borderColor: palette.border }]}>
        {content}
      </View>
    );
  }
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.pill,
        {
          backgroundColor: filled ? palette.fg : palette.bg,
          borderColor: active ? palette.fg : palette.border,
        },
        disabled && { opacity: 0.45 },
      ]}
    >
      {content}
    </TouchableOpacity>
  );
}

export function AdminBadge({
  label,
  tone = "slate",
}: {
  label: string;
  tone?: "emerald" | "amber" | "rose" | "slate";
}) {
  const map = {
    emerald: { fg: ADMIN.mint, bg: "rgba(16,185,129,0.10)" },
    amber: { fg: ADMIN.amber, bg: "rgba(245,158,11,0.10)" },
    rose: { fg: ADMIN.rose, bg: "rgba(244,63,94,0.10)" },
    slate: { fg: ADMIN.slate, bg: "rgba(148,163,184,0.10)" },
  }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: map.bg }]}>
      <Text style={[styles.badgeText, { color: map.fg }]}>{label}</Text>
    </View>
  );
}

export function AdminNotice({
  message,
  tone = "error",
  onRetry,
}: {
  message: string;
  tone?: "error" | "info";
  onRetry?: () => void;
}) {
  const color = tone === "error" ? ADMIN.rose : ADMIN.sky;
  return (
    <View style={[styles.notice, { borderColor: `${color}33`, backgroundColor: `${color}14` }]}>
      <MaterialIcons name={tone === "error" ? "error-outline" : "info-outline"} size={17} color={color} />
      <Text style={[styles.noticeText, { color }]}>{message}</Text>
      {onRetry ? (
        <TouchableOpacity onPress={onRetry}>
          <Text style={[styles.noticeText, { color, fontWeight: "800" }]}>Retry</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function AdminLoading({ label = "Loading..." }: { label?: string }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={ADMIN.mint} />
      <Text style={styles.loadingText}>{label}</Text>
    </View>
  );
}

export function AdminEmpty({
  icon = "inbox",
  title,
  message,
}: {
  icon?: IconName;
  title: string;
  message?: string;
}) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <MaterialIcons name={icon} size={30} color={ADMIN.dim} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {message ? <Text style={styles.emptyMessage}>{message}</Text> : null}
    </View>
  );
}

export function AdminSheet({
  visible,
  title,
  subtitle,
  icon,
  onClose,
  children,
  footer,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  icon?: IconName;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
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
            {icon ? (
              <View style={styles.sheetIcon}>
                <MaterialIcons name={icon} size={18} color={ADMIN.mint} />
              </View>
            ) : null}
            <View style={{ flex: 1 }}>
              <Text style={styles.sheetTitle}>{title}</Text>
              {subtitle ? <Text style={styles.sheetSubtitle}>{subtitle}</Text> : null}
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={10} style={styles.closeButton}>
              <MaterialIcons name="close" size={20} color={ADMIN.muted} />
            </TouchableOpacity>
          </View>
          <ScrollView
            style={{ flexShrink: 1 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.sheetBody}
          >
            {children}
          </ScrollView>
          {footer ? <View style={styles.sheetFooter}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function AdminField({
  label,
  error,
  hint,
  required,
  multiline,
  ...props
}: TextInputProps & {
  label: string;
  error?: string | null;
  hint?: string;
  required?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>
        {label}
        {required ? <Text style={{ color: ADMIN.rose }}> *</Text> : null}
      </Text>
      <TextInput
        placeholderTextColor={ADMIN.dim}
        multiline={multiline}
        {...props}
        style={[
          styles.input,
          multiline && { minHeight: 88, textAlignVertical: "top", paddingTop: 11 },
          error ? { borderColor: ADMIN.rose } : null,
          props.style,
        ]}
      />
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
      {!error && hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
    </View>
  );
}

export interface AdminOption {
  label: string;
  value: string;
  description?: string;
  section?: string;
}

export function AdminSelect({
  label,
  value,
  options,
  onChange,
  placeholder = "Select an option",
  error,
  disabled,
  searchable = false,
  required,
  hint,
}: {
  label: string;
  value?: string | null;
  options: AdminOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string | null;
  disabled?: boolean;
  searchable?: boolean;
  required?: boolean;
  hint?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = options.find((option) => option.value === (value || ""));
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return options;
    return options.filter((option) =>
      `${option.label} ${option.description || ""}`.toLowerCase().includes(needle),
    );
  }, [options, query]);

  const showSearch = searchable || options.length > 8;

  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>
        {label}
        {required ? <Text style={{ color: ADMIN.rose }}> *</Text> : null}
      </Text>
      <TouchableOpacity
        activeOpacity={0.8}
        disabled={disabled}
        onPress={() => {
          setQuery("");
          setOpen(true);
        }}
        style={[
          styles.input,
          styles.selectRow,
          disabled && { opacity: 0.5 },
          error ? { borderColor: ADMIN.rose } : null,
        ]}
      >
        <Text
          numberOfLines={1}
          style={{ flex: 1, color: selected ? ADMIN.text : ADMIN.dim, fontSize: 14 }}
        >
          {selected?.label || placeholder}
        </Text>
        <MaterialIcons name="expand-more" size={20} color={ADMIN.muted} />
      </TouchableOpacity>
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
      {!error && hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}

      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.modalRoot}>
          <Pressable style={styles.overlay} onPress={() => setOpen(false)} />
          <View style={styles.pickerSheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { marginLeft: 4 }]}>{label}</Text>
              <TouchableOpacity onPress={() => setOpen(false)} hitSlop={10} style={styles.closeButton}>
                <MaterialIcons name="close" size={20} color={ADMIN.muted} />
              </TouchableOpacity>
            </View>
            {showSearch ? (
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search..."
                placeholderTextColor={ADMIN.dim}
                autoCorrect={false}
                style={[styles.input, { marginBottom: 8 }]}
              />
            ) : null}
            <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 390 }}>
              {filtered.map((option, index) => {
                const isSelected = option.value === (value || "");
                const showSection =
                  Boolean(option.section) && option.section !== filtered[index - 1]?.section;
                return (
                  <View key={`${option.section || ""}:${option.value}`}>
                    {showSection ? (
                      <Text style={styles.optionSection}>{option.section}</Text>
                    ) : null}
                    <TouchableOpacity
                      style={styles.optionRow}
                      onPress={() => {
                        onChange(option.value);
                        setOpen(false);
                        setQuery("");
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.optionLabel,
                            isSelected && { color: ADMIN.mint, fontWeight: "800" },
                          ]}
                        >
                          {option.label}
                        </Text>
                        {option.description ? (
                          <Text style={styles.fieldHint}>{option.description}</Text>
                        ) : null}
                      </View>
                      {isSelected ? (
                        <MaterialIcons name="check" size={18} color={ADMIN.mint} />
                      ) : null}
                    </TouchableOpacity>
                  </View>
                );
              })}
              {!filtered.length ? (
                <Text style={[styles.fieldHint, { paddingVertical: 18, textAlign: "center" }]}>
                  No matching options.
                </Text>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

export function AdminSwitch({
  value,
  onChange,
  disabled,
  label,
}: {
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: Boolean(disabled) }}
      onPress={() => onChange(!value)}
      style={[
        styles.switchTrack,
        { backgroundColor: value ? ADMIN.primary : "#cbd5e1" },
        disabled && { opacity: 0.35 },
      ]}
    >
      <View style={[styles.switchThumb, value ? { transform: [{ translateX: 18 }] } : null]} />
    </TouchableOpacity>
  );
}

export function AdminCheckBox({
  checked,
  onPress,
  label,
  disabled,
}: {
  checked: boolean;
  onPress: () => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.78}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.checkRow,
        checked && {
          borderColor: "rgba(52,211,153,0.35)",
          backgroundColor: "rgba(16,185,129,0.10)",
        },
        disabled && { opacity: 0.4 },
      ]}
    >
      <View
        style={[
          styles.checkBox,
          checked && { backgroundColor: ADMIN.primary, borderColor: ADMIN.primary },
        ]}
      >
        {checked ? <MaterialIcons name="check" size={12} color="#fff" /> : null}
      </View>
      <Text
        numberOfLines={2}
        style={[styles.checkLabel, checked && { color: ADMIN.mint }]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

export function AdminConfirm({
  visible,
  title,
  message,
  confirmText = "Confirm",
  cancelText = "Cancel",
  danger,
  loading,
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.confirmRoot}>
        <Pressable style={styles.overlay} onPress={loading ? undefined : onCancel} />
        <View style={styles.confirmCard}>
          <View
            style={[
              styles.confirmIcon,
              { backgroundColor: danger ? "rgba(244,63,94,0.12)" : "rgba(16,185,129,0.12)" },
            ]}
          >
            <MaterialIcons
              name={danger ? "warning-amber" : "help-outline"}
              size={22}
              color={danger ? ADMIN.rose : ADMIN.mint}
            />
          </View>
          <Text style={styles.confirmTitle}>{title}</Text>
          <Text style={styles.confirmMessage}>{message}</Text>
          <View style={styles.confirmActions}>
            <AdminButton
              title={cancelText}
              variant="secondary"
              onPress={onCancel}
              disabled={loading}
              style={{ flex: 1 }}
            />
            <AdminButton
              title={confirmText}
              variant={danger ? "danger" : "primary"}
              onPress={onConfirm}
              loading={loading}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 42,
    borderRadius: 10,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
  },
  buttonCompact: { minHeight: 32, paddingHorizontal: 10, borderRadius: 8 },
  buttonText: { fontSize: 12, fontWeight: "800", letterSpacing: 0.2 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  pillText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.45,
    textTransform: "uppercase",
  },
  badge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 6 },
  badgeText: {
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  notice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  noticeText: { flex: 1, fontSize: 12, fontWeight: "600", lineHeight: 17 },
  loading: { alignItems: "center", justifyContent: "center", paddingVertical: 42, gap: 10 },
  loadingText: { color: ADMIN.muted, fontSize: 12, fontWeight: "600" },
  empty: {
    alignItems: "center",
    paddingVertical: 46,
    paddingHorizontal: 24,
    borderRadius: 22,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: ADMIN.borderStrong,
    backgroundColor: ADMIN.card,
  },
  emptyIcon: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ADMIN.surfaceMuted,
    marginBottom: 12,
  },
  emptyTitle: { color: ADMIN.text, fontSize: 15, fontWeight: "800" },
  emptyMessage: {
    color: ADMIN.dim,
    fontSize: 12,
    textAlign: "center",
    lineHeight: 18,
    marginTop: 5,
    maxWidth: 260,
  },
  modalRoot: { flex: 1, justifyContent: "flex-end" },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: ADMIN.overlay },
  sheet: {
    backgroundColor: ADMIN.elevated,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: ADMIN.borderStrong,
    paddingHorizontal: 18,
    paddingTop: 8,
    maxHeight: "93%",
  },
  pickerSheet: {
    backgroundColor: ADMIN.elevated,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: ADMIN.borderStrong,
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 26,
    maxHeight: "82%",
  },
  sheetHandle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#cbd5e1",
    alignSelf: "center",
    marginBottom: 12,
  },
  sheetHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 14 },
  sheetIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(16,185,129,0.12)",
  },
  sheetTitle: { color: ADMIN.text, fontSize: 17, fontWeight: "800" },
  sheetSubtitle: { color: ADMIN.muted, fontSize: 11.5, marginTop: 3, lineHeight: 16 },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ADMIN.surfaceMuted,
  },
  sheetBody: { paddingBottom: 10 },
  sheetFooter: {
    flexDirection: "row",
    gap: 10,
    paddingTop: 12,
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: ADMIN.divider,
  },
  field: { marginBottom: 14 },
  fieldLabel: {
    color: ADMIN.muted,
    fontSize: 10.5,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
    marginBottom: 7,
  },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: ADMIN.borderStrong,
    borderRadius: 10,
    backgroundColor: ADMIN.input,
    paddingHorizontal: 12,
    fontSize: 14,
    color: ADMIN.text,
  },
  selectRow: { flexDirection: "row", alignItems: "center" },
  fieldError: { color: ADMIN.rose, fontSize: 11.5, marginTop: 5, lineHeight: 16 },
  fieldHint: { color: ADMIN.dim, fontSize: 11.5, marginTop: 5, lineHeight: 16 },
  optionSection: {
    color: ADMIN.dim,
    fontSize: 9.5,
    fontWeight: "900",
    letterSpacing: 1.1,
    textTransform: "uppercase",
    marginTop: 10,
    marginBottom: 4,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: ADMIN.divider,
  },
  optionLabel: { color: ADMIN.text, fontSize: 14, fontWeight: "500" },
  switchTrack: { width: 42, height: 24, borderRadius: 12, padding: 2, justifyContent: "center" },
  switchThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#fff",
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  checkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: ADMIN.border,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  checkBox: {
    width: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: ADMIN.dim,
    alignItems: "center",
    justifyContent: "center",
  },
  checkLabel: { flex: 1, color: ADMIN.textSoft, fontSize: 11, fontWeight: "700" },
  confirmRoot: { flex: 1, justifyContent: "center", alignItems: "center", padding: 22 },
  confirmCard: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: ADMIN.elevated,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: ADMIN.borderStrong,
    padding: 20,
  },
  confirmIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  confirmTitle: { color: ADMIN.text, fontSize: 17, fontWeight: "800" },
  confirmMessage: { color: ADMIN.muted, fontSize: 12.5, lineHeight: 19, marginTop: 7 },
  confirmActions: { flexDirection: "row", gap: 10, marginTop: 18 },
});

export const adminUiStyles = styles;
