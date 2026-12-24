import { MaterialIcons } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EDU } from "./educationTheme";

export interface EducationSelectOption {
  label: string;
  value: string;
}

/**
 * Web-style directory/filter select. The trigger mirrors the web page's
 * rounded pill filters (or outlined selects in the learning-level panel);
 * options open in a bottom sheet for reliable touch targets on phones.
 */
export function EducationSelect({
  value,
  options,
  onChange,
  placeholder = "Select",
  title,
  searchable = false,
  searchPlaceholder = "Search...",
  emptyText = "No options found",
  variant = "pill",
  disabled = false,
  style,
}: {
  value: string;
  options: EducationSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  title?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyText?: string;
  variant?: "pill" | "outlined";
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const insets = useSafeAreaInsets();
  const selected = options.find((option) => option.value === value);
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return options;
    return options.filter((option) =>
      option.label.toLowerCase().includes(term),
    );
  }, [options, query]);

  const openSheet = () => {
    if (disabled) return;
    setQuery("");
    setOpen(true);
  };

  const pick = (next: string) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <>
      <TouchableOpacity
        activeOpacity={0.75}
        disabled={disabled}
        onPress={openSheet}
        style={[
          variant === "pill" ? styles.pill : styles.outlined,
          disabled && { opacity: 0.55 },
          style,
        ]}
        accessibilityRole="button"
        accessibilityLabel={title || selected?.label || placeholder}
      >
        <Text
          numberOfLines={1}
          style={[
            variant === "pill" ? styles.pillText : styles.outlinedText,
            !selected && styles.placeholder,
          ]}
        >
          {selected ? selected.label : placeholder}
        </Text>
        <MaterialIcons
          name="expand-more"
          size={variant === "pill" ? 20 : 18}
          color={EDU.onSurfaceVariant}
        />
      </TouchableOpacity>

      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => setOpen(false)}
        statusBarTranslucent
      >
        <View style={styles.modalRoot}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setOpen(false)}
          />
          <View
            style={[
              styles.sheet,
              { paddingBottom: Math.max(insets.bottom, 12) },
            ]}
          >
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle} numberOfLines={1}>
                {title || placeholder}
              </Text>
              <TouchableOpacity
                onPress={() => setOpen(false)}
                hitSlop={10}
                accessibilityLabel="Close options"
              >
                <MaterialIcons name="close" size={22} color={EDU.onSurfaceVariant} />
              </TouchableOpacity>
            </View>
            {searchable ? (
              <View style={styles.searchRow}>
                <MaterialIcons
                  name="search"
                  size={18}
                  color={EDU.onSurfaceVariant}
                />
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
              style={{ maxHeight: 420 }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {filtered.length === 0 ? (
                <Text style={styles.emptyText}>{emptyText}</Text>
              ) : (
                filtered.map((option, index) => {
                  const isSelected = option.value === value;
                  return (
                    <TouchableOpacity
                      key={`${option.value || "__empty"}-${index}`}
                      style={styles.optionRow}
                      onPress={() => pick(option.value)}
                    >
                      <Text
                        style={[
                          styles.optionText,
                          isSelected && styles.optionTextSelected,
                        ]}
                      >
                        {option.label}
                      </Text>
                      {isSelected ? (
                        <MaterialIcons
                          name="check"
                          size={19}
                          color={EDU.primary}
                        />
                      ) : null}
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: 36,
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainer,
    paddingLeft: 16,
    paddingRight: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 4,
  },
  pillText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: EDU.onSurface,
  },
  outlined: {
    minHeight: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    backgroundColor: EDU.surface,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  outlinedText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 19,
    color: EDU.onSurface,
  },
  placeholder: { color: "rgba(61,73,69,0.7)" },
  modalRoot: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    backgroundColor: EDU.surfaceContainerLowest,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingTop: 8,
    maxHeight: "82%",
    shadowColor: "#000000",
    shadowOpacity: 0.2,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -4 },
    elevation: 18,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(188,202,196,0.2)",
  },
  sheetTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: "700",
    color: EDU.onSurface,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    marginTop: 12,
    paddingHorizontal: 12,
    minHeight: 40,
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainer,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: EDU.onSurface,
    paddingVertical: 8,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: EDU.surfaceContainerLow,
  },
  optionText: {
    flex: 1,
    fontSize: 14,
    color: EDU.onSurface,
  },
  optionTextSelected: {
    color: EDU.primary,
    fontWeight: "700",
  },
  emptyText: {
    paddingHorizontal: 20,
    paddingVertical: 24,
    textAlign: "center",
    fontSize: 13,
    color: EDU.onSurfaceVariant,
  },
});
