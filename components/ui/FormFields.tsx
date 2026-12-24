import { UI } from "@/components/ui/kit";
import { useInsideModal } from "@/components/ui/modalNesting";
import { formatDateInput, toIsoDateOnly } from "@/lib/format";
import { MaterialIcons } from "@expo/vector-icons";
import DateTimePicker, { type DateTimePickerEvent } from "@react-native-community/datetimepicker";
import React, { useMemo, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Web tokens (aman_foundation/src/app/globals.css)
const TOKENS = {
  onSurface: "#191c1d",
  onSurfaceVariant: "#3d4945",
  outlineVariant: "#bccac4",
  surfaceContainer: "#edeeef",
  surfaceContainerLow: "#f3f4f5",
  primary: UI.primary,
  error: "#ba1a1a",
};

function FormLabel({
  label,
  required,
  variant = "form",
  compact,
}: {
  label: string;
  required?: boolean;
  variant?: "form" | "selector";
  compact?: boolean;
}) {
  return (
    <Text
      style={
        variant === "selector"
          ? styles.selectorLabel
          : compact
            ? styles.labelCompact
            : styles.label
      }
    >
      {label.toUpperCase()}
      {required ? <Text style={styles.requiredStar}> *</Text> : null}
    </Text>
  );
}

export function FormSection({
  title,
  children,
  last,
}: {
  title: string;
  children: React.ReactNode;
  last?: boolean;
}) {
  return (
    <View style={{ marginBottom: last ? 0 : 28 }}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

export function WebTextField({
  label,
  required,
  hint,
  error,
  multiline,
  compact,
  containerStyle,
  ...props
}: TextInputProps & {
  label?: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
  compact?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ marginBottom: compact ? 12 : 16 }, containerStyle]}>
      {label ? <FormLabel label={label} required={required} compact={compact} /> : null}
      <TextInput
        placeholderTextColor="rgba(61,73,69,0.7)"
        multiline={multiline}
        {...props}
        style={[
          styles.input,
          compact && styles.inputCompact,
          error && styles.inputError,
          multiline && styles.inputMultiline,
          compact && multiline && styles.inputMultilineCompact,
          props.editable === false && { backgroundColor: TOKENS.surfaceContainer },
          props.style,
        ]}
      />
      {error ? (
        <Text style={[styles.errorText, compact && styles.hintCompact]}>{error}</Text>
      ) : hint ? (
        <Text style={[styles.hint, compact && styles.hintCompact]}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function WebReadOnlyField({
  label,
  value,
}: {
  label: string;
  value?: string | number | null;
}) {
  return (
    <View style={{ marginBottom: 16 }}>
      <FormLabel label={label} />
      <View style={styles.readOnlyBox}>
        <Text style={styles.readOnlyText}>{value || "—"}</Text>
      </View>
    </View>
  );
}

export interface WebSelectOption {
  label: string;
  value: string;
}

export function WebSelectField({
  label,
  required,
  value,
  options,
  onChange,
  placeholder = "Select an option",
  searchPlaceholder = "Search...",
  emptyText = "No matches found",
  disabled = false,
  hint,
  error,
  labelVariant = "form",
  searchable = true,
  presentation = "inline",
  compact = false,
  containerStyle,
}: {
  label?: string;
  required?: boolean;
  value?: string | null;
  options: WebSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  hint?: string;
  error?: string | null;
  labelVariant?: "form" | "selector";
  searchable?: boolean;
  /** Inline expands under the field (safe inside modals); sheet opens a popup sheet. */
  presentation?: "inline" | "sheet";
  compact?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const insets = useSafeAreaInsets();
  const insideModal = useInsideModal();
  // A second native Modal inside WebModal loses focus/state while typing on
  // Android, so searchable selects stay inline inside modals. Non-searchable
  // selects open a picker sheet instead: expanding them inline would resize
  // their row and shift neighbouring fields (search bars, filters, form rows).
  const usesSheet =
    presentation === "sheet"
      ? !insideModal || !searchable
      : insideModal && !searchable;
  const renderInline = !usesSheet;
  const selected = options.find((option) => option.value === String(value ?? ""));
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return options;
    return options.filter((option) => option.label.toLowerCase().includes(term));
  }, [options, query]);

  const openPicker = () => {
    if (disabled) return;
    if (open) {
      setQuery("");
      setOpen(false);
      return;
    }
    setQuery("");
    setOpen(true);
  };

  const pick = (nextValue: string) => {
    onChange(nextValue);
    setQuery("");
    setOpen(false);
  };

  return (
    <View
      style={[
        { marginBottom: labelVariant === "selector" ? 0 : compact ? 12 : 16 },
        containerStyle,
      ]}
    >
      {label ? (
        <FormLabel
          label={label}
          required={required}
          variant={labelVariant}
          compact={compact}
        />
      ) : null}
      <TouchableOpacity
        activeOpacity={0.75}
        disabled={disabled}
        onPress={openPicker}
        style={[
          styles.selectTrigger,
          compact && styles.selectTriggerCompact,
          error && styles.inputError,
          labelVariant === "selector" && styles.selectTriggerSelector,
          disabled && { opacity: 0.6 },
        ]}
      >
        <Text
          numberOfLines={1}
          style={[
            styles.selectValue,
            labelVariant === "selector" && { fontWeight: "600" },
            !selected && styles.placeholderText,
          ]}
        >
          {selected ? selected.label : placeholder}
        </Text>
        <MaterialIcons
          name={open ? "expand-less" : "expand-more"}
          size={18}
          color={TOKENS.onSurfaceVariant}
        />
      </TouchableOpacity>
      {error ? (
        <Text style={[styles.errorText, compact && styles.hintCompact]}>{error}</Text>
      ) : hint ? (
        <Text style={[styles.hint, compact && styles.hintCompact]}>{hint}</Text>
      ) : null}

      {open && renderInline ? (
        <View style={styles.inlinePanel}>
          {searchable ? (
            <View style={styles.searchRow}>
              <MaterialIcons name="search" size={16} color={TOKENS.onSurfaceVariant} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={searchPlaceholder}
                placeholderTextColor="rgba(61,73,69,0.7)"
                style={styles.searchInput}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
              />
            </View>
          ) : null}
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled
            style={{ maxHeight: 240 }}
          >
            {!filtered.length ? (
              <Text style={styles.emptyText}>{emptyText}</Text>
            ) : (
              filtered.map((option) => {
                const isSelected = option.value === String(value ?? "");
                return (
                  <TouchableOpacity
                    key={option.value || "__empty__"}
                    style={styles.optionRow}
                    onPress={() => pick(option.value)}
                  >
                    <Text
                      style={[
                        styles.optionText,
                        isSelected && { color: TOKENS.primary, fontWeight: "600" },
                      ]}
                    >
                      {option.label}
                    </Text>
                    {isSelected ? (
                      <MaterialIcons name="check" size={18} color={TOKENS.primary} />
                    ) : null}
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>
        </View>
      ) : null}

      {open && usesSheet ? (
        <Modal
          visible={open}
          transparent
          animationType="slide"
          onRequestClose={() => setOpen(false)}
          statusBarTranslucent
        >
          <View style={styles.modalRoot}>
            <Pressable style={styles.modalOverlay} onPress={() => setOpen(false)} />
            <View style={[styles.pickerSheet, { paddingBottom: Math.max(insets.bottom, 14) }]}>
              <View style={styles.pickerHeader}>
                <Text style={styles.pickerTitle} numberOfLines={1}>
                  {label || placeholder}
                </Text>
                <TouchableOpacity onPress={() => setOpen(false)} hitSlop={10}>
                  <MaterialIcons name="close" size={20} color={TOKENS.onSurfaceVariant} />
                </TouchableOpacity>
              </View>
              {searchable ? (
                <View style={styles.searchRow}>
                  <MaterialIcons name="search" size={16} color={TOKENS.onSurfaceVariant} />
                  <TextInput
                    value={query}
                    onChangeText={setQuery}
                    placeholder={searchPlaceholder}
                    placeholderTextColor="rgba(61,73,69,0.7)"
                    style={styles.searchInput}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="search"
                  />
                </View>
              ) : null}
              <ScrollView
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                style={{ maxHeight: 400 }}
              >
                {!filtered.length ? (
                  <Text style={styles.emptyText}>{emptyText}</Text>
                ) : (
                  filtered.map((option) => {
                    const isSelected = option.value === String(value ?? "");
                    return (
                      <TouchableOpacity
                        key={option.value || "__empty__"}
                        style={styles.optionRow}
                        onPress={() => pick(option.value)}
                      >
                        <Text
                          style={[
                            styles.optionText,
                            isSelected && { color: TOKENS.primary, fontWeight: "600" },
                          ]}
                        >
                          {option.label}
                        </Text>
                        {isSelected ? (
                          <MaterialIcons name="check" size={18} color={TOKENS.primary} />
                        ) : null}
                      </TouchableOpacity>
                    );
                  })
                )}
              </ScrollView>
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

function parseIsoLocal(value: string | Date | null | undefined, fallback?: Date): Date {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  const iso = toIsoDateOnly(value);
  if (iso) {
    const [year, month, day] = iso.split("-").map(Number);
    const date = new Date(year, month - 1, day, 12, 0, 0, 0);
    if (!Number.isNaN(date.getTime())) return date;
  }
  return fallback ? new Date(fallback) : new Date();
}

function formatTimeValue(date: Date): string {
  return `${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes(),
  ).padStart(2, "0")}`;
}

function parseTimeValue(
  value: string | null | undefined,
  fallback: Date = new Date(),
): Date {
  const match = String(value ?? "")
    .trim()
    .match(/^(\d{1,2}):(\d{2})/);
  if (match) {
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59) {
      const date = new Date(fallback);
      date.setHours(hours, minutes, 0, 0);
      return date;
    }
  }
  return new Date(fallback);
}

function formatTimeDisplay(value: string | null | undefined): string {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  const match = raw.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return raw;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return raw;
  const suffix = hours < 12 ? "AM" : "PM";
  const displayHours = hours % 12 || 12;
  return `${String(displayHours).padStart(2, "0")}:${String(minutes).padStart(
    2,
    "0",
  )} ${suffix}`;
}

/** Time picker counterpart to WebDateField, matching the web's `<input type="time">`. */
export function WebTimeField({
  label,
  required,
  value,
  onChange,
  placeholder = "HH:MM",
  hint,
  error,
  disabled = false,
  compact = false,
  containerStyle,
}: {
  label?: string;
  required?: boolean;
  value?: string | null;
  onChange: (timeValue: string) => void;
  placeholder?: string;
  hint?: string;
  error?: string | null;
  disabled?: boolean;
  compact?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<Date>(() => parseTimeValue(value));
  const display = formatTimeDisplay(value);

  const openPicker = () => {
    if (disabled) return;
    setPending(parseTimeValue(value));
    setOpen(true);
  };

  const handleAndroidChange = (
    event: DateTimePickerEvent,
    selected?: Date,
  ) => {
    setOpen(false);
    if (event.type === "dismissed" || !selected) return;
    onChange(formatTimeValue(selected));
  };

  return (
    <View style={[{ marginBottom: compact ? 12 : 16 }, containerStyle]}>
      {label ? (
        <FormLabel label={label} required={required} compact={compact} />
      ) : null}
      <TouchableOpacity
        activeOpacity={0.75}
        disabled={disabled}
        onPress={openPicker}
        style={[
          styles.input,
          compact && styles.inputCompact,
          error && styles.inputError,
          styles.dateRow,
          disabled && { opacity: 0.6 },
        ]}
      >
        <Text style={[styles.dateText, !display && styles.placeholderText]}>
          {display || placeholder}
        </Text>
        <MaterialIcons
          name="schedule"
          size={compact ? 15 : 16}
          color={TOKENS.onSurfaceVariant}
        />
      </TouchableOpacity>
      {error ? (
        <Text style={[styles.errorText, compact && styles.hintCompact]}>
          {error}
        </Text>
      ) : hint ? (
        <Text style={[styles.hint, compact && styles.hintCompact]}>{hint}</Text>
      ) : null}

      {open && Platform.OS === "android" ? (
        <DateTimePicker
          value={pending}
          mode="time"
          display="default"
          onChange={handleAndroidChange}
        />
      ) : null}

      {open && Platform.OS === "ios" ? (
        <View style={styles.dateInlinePanel}>
          <View style={styles.dateSheetHeader}>
            <TouchableOpacity onPress={() => setOpen(false)} hitSlop={8}>
              <Text style={styles.dateSheetCancel}>Cancel</Text>
            </TouchableOpacity>
            <Text style={styles.dateInlineTitle}>{label || "Select time"}</Text>
            <TouchableOpacity
              onPress={() => {
                onChange(formatTimeValue(pending));
                setOpen(false);
              }}
              hitSlop={8}
            >
              <Text style={styles.dateSheetDone}>Done</Text>
            </TouchableOpacity>
          </View>
          <DateTimePicker
            value={pending}
            mode="time"
            display="spinner"
            onChange={(_event, selected) => {
              if (selected) setPending(selected);
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

export function WebDateField({
  label,
  required,
  value,
  onChange,
  min,
  max,
  placeholder = "dd-mm-yyyy",
  hint,
  error,
  disabled = false,
  compact = false,
  containerStyle,
}: {
  label?: string;
  required?: boolean;
  value?: string | null;
  onChange: (isoValue: string) => void;
  min?: string | Date | null;
  max?: string | Date | null;
  placeholder?: string;
  hint?: string;
  error?: string | null;
  disabled?: boolean;
  compact?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
}) {
  const [open, setOpen] = useState(false);
  const maxDate = max ? parseIsoLocal(max) : undefined;
  const minDate = min ? parseIsoLocal(min) : undefined;
  const fallbackDate = (): Date => {
    const now = new Date();
    if (minDate && minDate.getTime() > now.getTime()) return minDate;
    if (maxDate && maxDate.getTime() < now.getTime()) return maxDate;
    return now;
  };
  const [pending, setPending] = useState<Date>(() => parseIsoLocal(value, fallbackDate()));
  const display = formatDateInput(value);

  const openPicker = () => {
    if (disabled) return;
    setPending(parseIsoLocal(value, fallbackDate()));
    setOpen(true);
  };

  const handleAndroidChange = (event: DateTimePickerEvent, selected?: Date) => {
    setOpen(false);
    if (event.type === "dismissed" || !selected) return;
    onChange(toIsoDateOnly(selected));
  };

  return (
    <View style={[{ marginBottom: compact ? 12 : 16 }, containerStyle]}>
      {label ? <FormLabel label={label} required={required} compact={compact} /> : null}
      <TouchableOpacity
        activeOpacity={0.75}
        disabled={disabled}
        onPress={openPicker}
        style={[
          styles.input,
          compact && styles.inputCompact,
          error && styles.inputError,
          styles.dateRow,
          disabled && { opacity: 0.6 },
        ]}
      >
        <Text style={[styles.dateText, !display && styles.placeholderText]}>
          {display || placeholder}
        </Text>
        <MaterialIcons
          name="calendar-today"
          size={compact ? 15 : 16}
          color={TOKENS.onSurfaceVariant}
        />
      </TouchableOpacity>
      {error ? (
        <Text style={[styles.errorText, compact && styles.hintCompact]}>{error}</Text>
      ) : hint ? (
        <Text style={[styles.hint, compact && styles.hintCompact]}>{hint}</Text>
      ) : null}

      {open && Platform.OS === "android" ? (
        <DateTimePicker
          value={pending}
          mode="date"
          display="default"
          minimumDate={minDate}
          maximumDate={maxDate}
          onChange={handleAndroidChange}
        />
      ) : null}

      {open && Platform.OS === "ios" ? (
        <View style={styles.dateInlinePanel}>
          <View style={styles.dateSheetHeader}>
            <TouchableOpacity onPress={() => setOpen(false)} hitSlop={8}>
              <Text style={styles.dateSheetCancel}>Cancel</Text>
            </TouchableOpacity>
            <Text style={styles.dateInlineTitle}>{label || "Select date"}</Text>
            <TouchableOpacity
              onPress={() => {
                onChange(toIsoDateOnly(pending));
                setOpen(false);
              }}
              hitSlop={8}
            >
              <Text style={styles.dateSheetDone}>Done</Text>
            </TouchableOpacity>
          </View>
          <DateTimePicker
            value={pending}
            mode="date"
            display="spinner"
            minimumDate={minDate}
            maximumDate={maxDate}
            onChange={(_event, selected) => {
              if (selected) setPending(selected);
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    color: TOKENS.onSurfaceVariant,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  labelCompact: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    color: TOKENS.onSurfaceVariant,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  selectorLabel: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "700",
    color: TOKENS.onSurfaceVariant,
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 8,
  },
  requiredStar: { color: TOKENS.error },
  sectionTitle: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "700",
    color: TOKENS.onSurface,
    marginBottom: 12,
  },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: TOKENS.outlineVariant,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: TOKENS.onSurface,
    backgroundColor: "#ffffff",
  },
  inputCompact: {
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  inputMultiline: { minHeight: 84, textAlignVertical: "top", paddingTop: 11 },
  inputMultilineCompact: { minHeight: 78, paddingTop: 8 },
  hint: {
    fontSize: 11,
    lineHeight: 15,
    color: TOKENS.onSurfaceVariant,
    marginTop: 5,
  },
  hintCompact: { marginTop: 4 },
  inputError: { borderColor: TOKENS.error },
  errorText: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "500",
    color: TOKENS.error,
    marginTop: 5,
  },
  readOnlyBox: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: TOKENS.outlineVariant,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: TOKENS.surfaceContainer,
    justifyContent: "center",
  },
  readOnlyText: { fontSize: 14, color: TOKENS.onSurface },
  selectTrigger: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: TOKENS.outlineVariant,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    backgroundColor: "#ffffff",
  },
  selectTriggerCompact: {
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  selectTriggerSelector: {
    borderRadius: 24,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  selectValue: { flex: 1, fontSize: 14, color: TOKENS.onSurface },
  placeholderText: { color: "rgba(61,73,69,0.7)" },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  dateText: { flex: 1, fontSize: 14, color: TOKENS.onSurface },
  modalRoot: { flex: 1, justifyContent: "flex-end" },
  modalOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(15,23,42,0.45)" },
  pickerSheet: {
    backgroundColor: "#ffffff",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: 16,
    paddingTop: 12,
    maxHeight: "72%",
  },
  pickerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 12,
  },
  pickerTitle: { flex: 1, fontSize: 16, fontWeight: "700", color: TOKENS.onSurface },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#f1f5f9",
    borderRadius: 16,
    paddingHorizontal: 12,
    minHeight: 40,
    marginBottom: 8,
  },
  searchInput: { flex: 1, fontSize: 14, color: TOKENS.onSurface, paddingVertical: 6 },
  emptyText: {
    fontSize: 12,
    fontStyle: "italic",
    color: TOKENS.onSurfaceVariant,
    paddingVertical: 14,
    paddingHorizontal: 4,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  optionText: { flex: 1, fontSize: 14, color: TOKENS.onSurface },
  inlinePanel: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: TOKENS.outlineVariant,
    borderRadius: 16,
    backgroundColor: "#ffffff",
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 4,
    shadowColor: "#000000",
    shadowOpacity: 0.1,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  dateInlinePanel: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: TOKENS.outlineVariant,
    borderRadius: 16,
    backgroundColor: "#ffffff",
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 4,
  },
  dateInlineTitle: { flex: 1, fontSize: 14, fontWeight: "700", color: TOKENS.onSurface },
  dateSheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 4,
    marginBottom: 4,
  },
  dateSheetCancel: { fontSize: 14, color: TOKENS.onSurfaceVariant, fontWeight: "600" },
  dateSheetDone: { fontSize: 14, color: TOKENS.primary, fontWeight: "700" },
});
