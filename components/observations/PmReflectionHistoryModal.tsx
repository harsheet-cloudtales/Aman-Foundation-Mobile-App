import {
  CATEGORY_COUNT,
  COMPETENCY_CATEGORIES,
  DEFAULT_MATRIX_COLOR,
  MATRIX_CELLS,
  MATRIX_HEADERS,
  levelStyle,
  type PmReflection,
  type PmReflectionRow,
} from "@/lib/observations";
import { observationsApi } from "@/lib/services/observations";
import { useToast } from "@/context/ToastContext";
import { errorMessage, formatDate } from "@/lib/format";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { ErrorNotice } from "@/components/ui/kit";
import { WebModal } from "@/components/ui/WebModal";
import { ActionButton, InlineConfirmCard, OBS, TextAction } from "./shared";

function SectionHeading({ title }: { title: string }) {
  return <Text style={styles.viewerSectionTitle}>{title}</Text>;
}

function ReflectionViewer({ reflection }: { reflection: PmReflection }) {
  const responses = reflection.responses || {};
  const matrix = reflection.matrix || {};

  return (
    <View style={{ gap: 24 }}>
      <View>
        <SectionHeading title="Competency Matrix" />
        <View style={{ gap: 10 }}>
          {MATRIX_CELLS.map((cell) => (
            <View key={cell.key} style={styles.viewerMatrixCell}>
              <View
                style={[
                  styles.viewerMatrixDot,
                  { backgroundColor: matrix[cell.key] || DEFAULT_MATRIX_COLOR },
                ]}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.viewerMatrixKey}>{cell.key.replace("_", ", ")}</Text>
                <Text style={styles.viewerMatrixLabel}>{cell.label}</Text>
              </View>
            </View>
          ))}
        </View>
      </View>

      <View>
        <SectionHeading title="Competency Ratings" />
        <View style={{ gap: 16 }}>
          {COMPETENCY_CATEGORIES.map((category) => (
            <View key={category.key}>
              <Text style={styles.viewerCategoryTitle}>{category.label}</Text>
              <View style={styles.viewerRatingWrap}>
                {Array.from({ length: CATEGORY_COUNT }, (_, index) => {
                  const key = `${category.prefix}${index + 1}`;
                  const level = responses[key];
                  const palette = levelStyle(level);
                  return (
                    <View key={key} style={styles.viewerRatingChip}>
                      <Text style={styles.viewerRatingKey}>{key}</Text>
                      <View
                        style={[
                          styles.viewerRatingLevel,
                          { backgroundColor: palette.bg },
                        ]}
                      >
                        <Text style={{ color: palette.fg, fontSize: 11.5, fontWeight: "600" }}>
                          {level || "—"}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          ))}
        </View>
      </View>

      {reflection.notes ? (
        <View>
          <SectionHeading title="Notes" />
          <Text style={styles.viewerNotes}>{reflection.notes}</Text>
        </View>
      ) : null}
    </View>
  );
}

export function PmReflectionHistoryModal({
  fellow,
  canDelete,
  onClose,
  onAddNew,
  onEdit,
  onChanged,
}: {
  fellow: PmReflectionRow;
  canDelete: boolean;
  onClose: () => void;
  onAddNew: () => void;
  onEdit: (reflection: PmReflection) => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  const [items, setItems] = useState<PmReflection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<PmReflection | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<PmReflection | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await observationsApi.listPmReflectionHistory(fellow.id);
      if (response.success) {
        setItems(response.data || []);
      } else {
        setError(response.error || "Failed to load reflection history");
      }
    } catch (err) {
      setError(errorMessage(err, "An error occurred while loading history"));
    } finally {
      setLoading(false);
    }
  }, [fellow.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRequestClose = () => {
    if (viewing) {
      setViewing(null);
      return;
    }
    if (confirmDelete) {
      if (!deleting) setConfirmDelete(null);
      return;
    }
    onClose();
  };

  const handleDelete = async () => {
    if (!confirmDelete || deleting) return;
    setDeleting(true);
    try {
      const response = await observationsApi.deletePmReflection(fellow.id, confirmDelete.id);
      if (response.success) {
        toast.success("PM reflection deleted successfully!");
        setConfirmDelete(null);
        onChanged();
        await load();
      } else {
        toast.error(response.error || "Failed to delete PM reflection");
      }
    } catch (err) {
      toast.error(errorMessage(err, "An error occurred while deleting the reflection"));
    } finally {
      setDeleting(false);
    }
  };

  const title = viewing
    ? "POST LDJC PM Reflection"
    : confirmDelete
      ? "Delete PM Reflection"
      : "Reflection History";
  const subtitle = viewing
    ? `${formatDate(viewing.date)}${viewing.author?.name ? ` • Reviewed by ${viewing.author.name}` : ""}`
    : fellow.name;

  return (
    <WebModal
      visible
      title={title}
      subtitle={subtitle}
      icon={!viewing && !confirmDelete ? "history" : undefined}
      onClose={handleRequestClose}
      maxHeightRatio={0.9}
      footer={
        viewing ? (
          <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
            <ActionButton
              title="Close"
              onPress={() => setViewing(null)}
              variant="primary"
              compact
            />
          </View>
        ) : confirmDelete ? undefined : (
          <View style={styles.historyFooter}>
            <ActionButton
              title="Add new"
              icon="add"
              onPress={onAddNew}
              variant="primary"
              compact
            />
            <ActionButton title="Close" onPress={onClose} variant="outline" compact />
          </View>
        )
      }
    >
      {viewing ? (
        <ReflectionViewer reflection={viewing} />
      ) : confirmDelete ? (
        <InlineConfirmCard
          message="Are you sure you want to delete this PM reflection? This action is permanent and cannot be undone."
          loading={deleting}
          onConfirm={() => void handleDelete()}
          onCancel={() => setConfirmDelete(null)}
        />
      ) : loading ? (
        <View style={styles.historyLoading}>
          <ActivityIndicator color={OBS.primary} />
        </View>
      ) : error ? (
        <ErrorNotice message={error} onRetry={() => void load()} />
      ) : items.length === 0 ? (
        <Text style={styles.historyEmpty}>No reflections recorded yet.</Text>
      ) : (
        <View style={{ gap: 12 }}>
          {items.map((reflection) => {
            const matrix = reflection.matrix || {};
            return (
              <View key={reflection.id} style={styles.historyItem}>
                <TouchableOpacity
                  activeOpacity={0.7}
                  style={{ flex: 1 }}
                  onPress={() => setViewing(reflection)}
                >
                  <Text style={styles.historyItemDate}>{formatDate(reflection.date)}</Text>
                  <View style={styles.historyDots}>
                    {MATRIX_HEADERS.map((header) => (
                      <View
                        key={header.key}
                        accessibilityLabel={`${header.label}: ${header.full}`}
                        style={[
                          styles.historyDot,
                          { backgroundColor: matrix[header.key] || DEFAULT_MATRIX_COLOR },
                        ]}
                      />
                    ))}
                  </View>
                  {reflection.author?.name ? (
                    <Text style={styles.historyAuthor}>
                      Reviewed by {reflection.author.name}
                    </Text>
                  ) : null}
                </TouchableOpacity>
                <View style={styles.historyItemActions}>
                  <TextAction
                    label="Edit"
                    tone="primary"
                    onPress={() => onEdit(reflection)}
                  />
                  {canDelete ? (
                    <TouchableOpacity
                      onPress={() => setConfirmDelete(reflection)}
                      hitSlop={8}
                      accessibilityLabel="Delete reflection"
                    >
                      <MaterialIcons name="delete" size={19} color={OBS.onSurfaceVariant} />
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </WebModal>
  );
}

const styles = StyleSheet.create({
  historyFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  historyLoading: { paddingVertical: 36, alignItems: "center" },
  historyEmpty: {
    paddingVertical: 28,
    textAlign: "center",
    fontSize: 13.5,
    color: OBS.onSurfaceVariant,
  },
  historyItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    backgroundColor: OBS.surfaceContainerLowest,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.25)",
    padding: 12,
  },
  historyItemDate: { fontSize: 14, fontWeight: "600", color: OBS.onSurface },
  historyDots: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 },
  historyDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.1)",
  },
  historyAuthor: { fontSize: 11.5, color: OBS.onSurfaceVariant, marginTop: 8 },
  historyItemActions: { flexDirection: "row", alignItems: "center", gap: 12 },

  viewerSectionTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: OBS.primary,
    textTransform: "uppercase",
    letterSpacing: 0.8,
    paddingBottom: 8,
    marginBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(188,202,196,0.25)",
  },
  viewerMatrixCell: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.25)",
    padding: 14,
  },
  viewerMatrixDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.1)",
  },
  viewerMatrixKey: { fontSize: 13, fontWeight: "700", color: OBS.onSurface },
  viewerMatrixLabel: { fontSize: 11.5, color: OBS.onSurfaceVariant, marginTop: 1 },
  viewerCategoryTitle: { fontSize: 13.5, fontWeight: "700", color: OBS.onSurface, marginBottom: 8 },
  viewerRatingWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  viewerRatingChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.25)",
    backgroundColor: OBS.surfaceContainerLowest,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  viewerRatingKey: { fontSize: 11.5, fontWeight: "700", color: OBS.onSurfaceVariant },
  viewerRatingLevel: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
  viewerNotes: { fontSize: 13.5, lineHeight: 21, color: OBS.onSurface },
});
