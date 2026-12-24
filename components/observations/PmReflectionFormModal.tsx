import {
  CATEGORY_COUNT,
  COMPETENCY_CATEGORIES,
  COMPETENCY_KEYS,
  DEFAULT_MATRIX_COLOR,
  LEVELS,
  MATRIX_CELLS,
  MATRIX_COLORS,
  getDefaultMatrix,
  getDefaultResponses,
  observationDateKey,
  type PmReflection,
  type PmReflectionPayload,
} from "@/lib/observations";
import { observationsApi } from "@/lib/services/observations";
import { useToast } from "@/context/ToastContext";
import { errorMessage } from "@/lib/format";
import { getISTDateKey } from "@/lib/time";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebDateField, WebSelectField, WebTextField } from "@/components/ui/FormFields";
import { ActionButton, OBS } from "./shared";

const LEVEL_OPTIONS = LEVELS.map((level) => ({ label: level, value: level }));

function initialResponses(reflection: PmReflection | null): Record<string, string> {
  const next = getDefaultResponses();
  const source = reflection?.responses;
  if (source && typeof source === "object") {
    for (const key of COMPETENCY_KEYS) {
      const value = source[key];
      if (typeof value === "string") next[key] = value;
    }
  }
  return next;
}

function initialMatrix(reflection: PmReflection | null): Record<string, string> {
  const next = getDefaultMatrix();
  const source = reflection?.matrix;
  if (source && typeof source === "object") {
    for (const cell of MATRIX_CELLS) {
      const value = source[cell.key];
      if (typeof value === "string" && value) next[cell.key] = value;
    }
  }
  return next;
}

export function PmReflectionFormModal({
  fellowId,
  reflection,
  onClose,
  onSave,
}: {
  fellowId: string;
  reflection: PmReflection | null;
  onClose: () => void;
  onSave: (saved: PmReflection) => void;
}) {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const scrollRef = useRef<ScrollView>(null);
  const isNew = !reflection;

  const [date, setDate] = useState(() =>
    reflection?.date ? observationDateKey(reflection.date) : getISTDateKey(),
  );
  const [responses, setResponses] = useState(() => initialResponses(reflection));
  const [matrix, setMatrix] = useState(() => initialMatrix(reflection));
  const [notes, setNotes] = useState(reflection?.notes || "");
  const [saving, setSaving] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const updateResponse = (key: string, value: string) => {
    setResponses((current) => ({ ...current, [key]: value }));
  };

  const updateMatrix = (key: string, value: string) => {
    setMatrix((current) => ({ ...current, [key]: value }));
  };

  const handleSave = async () => {
    if (saving) return;
    if (!date) {
      toast.error("Please select a reflection date");
      return;
    }

    const payload: PmReflectionPayload = { date, responses, matrix, notes };
    setSaving(true);
    try {
      const response = isNew
        ? await observationsApi.createPmReflection(fellowId, payload)
        : await observationsApi.updatePmReflection(fellowId, reflection.id, payload);

      if (response.success) {
        toast.success(isNew ? "PM reflection saved!" : "PM reflection updated!");
        onSave(response.data);
      } else {
        toast.error(response.error || "Failed to save PM reflection");
      }
    } catch (error) {
      toast.error(errorMessage(error, "An error occurred while saving"));
    } finally {
      setSaving(false);
    }
  };

  const scrollToTop = () => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.headerTitle}>POST LDJC PM Reflection</Text>
            <Text style={styles.headerSubtitle}>
              Leadership Development Journey Conversation review
            </Text>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.headerClose} hitSlop={8}>
            <MaterialIcons name="close" size={24} color={OBS.onSurface} />
          </TouchableOpacity>
        </View>

        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={(event) => {
            const next = event.nativeEvent.contentOffset.y > 220;
            setShowBackToTop((current) => (current === next ? current : next));
          }}
        >
          <WebDateField
            label="Reflection Date"
            required
            value={date}
            onChange={setDate}
            containerStyle={{ marginBottom: 24 }}
          />

          {COMPETENCY_CATEGORIES.map((category) => (
            <View key={category.key} style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>
                {category.label} ({category.prefix}1 - {category.prefix}
                {CATEGORY_COUNT})
              </Text>
              {Array.from({ length: CATEGORY_COUNT }, (_, index) => {
                const key = `${category.prefix}${index + 1}`;
                return (
                  <WebSelectField
                    key={key}
                    label={key}
                    value={responses[key] || ""}
                    options={LEVEL_OPTIONS}
                    onChange={(value) => updateResponse(key, value)}
                    placeholder="Select level..."
                    searchable={false}
                    presentation="inline"
                    compact
                    containerStyle={{ marginBottom: 12 }}
                  />
                );
              })}
            </View>
          ))}

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Competency Matrix</Text>
            <Text style={styles.sectionDescription}>
              Select a color for each cell to indicate the fellow&apos;s current standing.
            </Text>
            {MATRIX_CELLS.map((cell) => {
              const color = matrix[cell.key] || DEFAULT_MATRIX_COLOR;
              return (
                <View
                  key={cell.key}
                  style={[styles.matrixCell, { backgroundColor: `${color}22` }]}
                >
                  <View style={styles.matrixCellHeader}>
                    <View
                      style={[styles.matrixPreview, { backgroundColor: color }]}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.matrixKey}>{cell.key.replace("_", ", ")}</Text>
                      <Text style={styles.matrixLabel}>{cell.label}</Text>
                    </View>
                  </View>
                  <View style={styles.swatchRow}>
                    {MATRIX_COLORS.map((option) => {
                      const selected = matrix[cell.key] === option.hex;
                      return (
                        <Pressable
                          key={option.hex}
                          accessibilityRole="button"
                          accessibilityLabel={`${cell.key} ${option.label}`}
                          onPress={() => updateMatrix(cell.key, option.hex)}
                          style={[
                            styles.swatchOuter,
                            selected && { borderColor: OBS.onSurface },
                          ]}
                        >
                          <View
                            style={[
                              styles.swatchInner,
                              { backgroundColor: option.hex },
                            ]}
                          />
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Notes for the Fellow</Text>
            <WebTextField
              value={notes}
              onChangeText={setNotes}
              placeholder="Add your notes, feedback and areas for the fellow to focus on... (use - for bullet points)"
              multiline
              containerStyle={{ marginBottom: 0 }}
            />
          </View>
        </ScrollView>

        {showBackToTop ? (
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={scrollToTop}
            style={[styles.backToTop, { bottom: insets.bottom + 78 }]}
          >
            <MaterialIcons name="arrow-upward" size={14} color={OBS.onSurface} />
            <Text style={styles.backToTopText}>BACK TO TOP</Text>
          </TouchableOpacity>
        ) : null}

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <ActionButton
            title="Close"
            onPress={onClose}
            variant="outline"
            disabled={saving}
            style={{ flex: 1 }}
          />
          <ActionButton
            title={saving ? "Saving..." : isNew ? "Save Reflection" : "Update Reflection"}
            onPress={handleSave}
            variant="primary"
            loading={saving}
            disabled={saving}
            style={{ flex: 1 }}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#ffffff" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(188,202,196,0.25)",
    backgroundColor: "#ffffff",
    shadowColor: "#000000",
    shadowOpacity: 0.05,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
    zIndex: 10,
  },
  headerTitle: { fontSize: 18, fontWeight: "700", color: OBS.onSurface },
  headerSubtitle: { fontSize: 12, color: OBS.onSurfaceVariant, marginTop: 2 },
  headerClose: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: { flex: 1, backgroundColor: OBS.surface },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 32,
  },
  sectionCard: {
    backgroundColor: OBS.surfaceContainerLowest,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.25)",
    padding: 16,
    marginBottom: 20,
    shadowColor: "#000000",
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: OBS.onSurface,
    marginBottom: 14,
  },
  sectionDescription: {
    fontSize: 13,
    lineHeight: 19,
    color: OBS.onSurfaceVariant,
    marginTop: -8,
    marginBottom: 14,
  },
  matrixCell: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.25)",
    padding: 14,
    marginBottom: 12,
  },
  matrixCellHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 12,
  },
  matrixPreview: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.1)",
  },
  matrixKey: { fontSize: 13, fontWeight: "700", color: OBS.onSurface },
  matrixLabel: { fontSize: 11.5, color: OBS.onSurfaceVariant, marginTop: 1 },
  swatchRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  swatchOuter: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  swatchInner: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.08)",
  },
  backToTop: {
    position: "absolute",
    right: 16,
    zIndex: 30,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.45)",
    backgroundColor: "rgba(255,255,255,0.96)",
    paddingHorizontal: 12,
    paddingVertical: 7,
    shadowColor: "#000000",
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 5,
  },
  backToTopText: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.7,
    color: OBS.onSurface,
  },
  footer: {
    flexDirection: "row",
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(188,202,196,0.25)",
    backgroundColor: "#ffffff",
    paddingHorizontal: 16,
    paddingTop: 12,
  },
});
