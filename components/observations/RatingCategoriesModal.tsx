import type { RatingCategory } from "@/lib/observations";
import { observationsApi } from "@/lib/services/observations";
import { useToast } from "@/context/ToastContext";
import { errorMessage } from "@/lib/format";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { WebModal } from "@/components/ui/WebModal";
import { ActionButton, InlineConfirmCard, OBS } from "./shared";

export function RatingCategoriesModal({
  categories,
  onClose,
  onChanged,
}: {
  categories: RatingCategory[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  const [items, setItems] = useState<RatingCategory[]>(categories);
  const [label, setLabel] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmCategory, setConfirmCategory] = useState<RatingCategory | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setItems(categories);
  }, [categories]);

  const handleAdd = async () => {
    const trimmed = label.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    try {
      const response = await observationsApi.addRatingCategory(trimmed);
      if (response.success) {
        setItems((current) =>
          current.some((category) => category.id === response.data.id)
            ? current
            : [...current, response.data],
        );
        setLabel("");
        toast.success("Rating category added!");
        onChanged();
      } else {
        toast.error(response.error || "Failed to add rating category");
      }
    } catch (error) {
      toast.error(errorMessage(error, "An error occurred while adding the category"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmCategory || deleting) return;
    setDeleting(true);
    try {
      const response = await observationsApi.deleteRatingCategory(confirmCategory.id);
      if (response.success) {
        setItems((current) =>
          current.filter((category) => category.id !== confirmCategory.id),
        );
        setConfirmCategory(null);
        toast.success("Rating category deleted!");
        onChanged();
      } else {
        toast.error(response.error || "Failed to delete rating category");
      }
    } catch (error) {
      toast.error(errorMessage(error, "An error occurred while deleting the category"));
    } finally {
      setDeleting(false);
    }
  };

  const handleRequestClose = () => {
    if (confirmCategory) {
      if (!deleting) setConfirmCategory(null);
      return;
    }
    onClose();
  };

  return (
    <WebModal
      visible
      title={confirmCategory ? "Delete Rating Category" : "Manage Ratings"}
      subtitle={
        confirmCategory
          ? undefined
          : "Add or remove the rating categories shown for every fellow performance."
      }
      onClose={handleRequestClose}
      maxHeightRatio={0.86}
      footer={
        confirmCategory ? undefined : (
          <View>
            <Text style={styles.addLabel}>ADD RATING CATEGORY</Text>
            <View style={styles.addRow}>
              <TextInput
                value={label}
                onChangeText={setLabel}
                onSubmitEditing={() => void handleAdd()}
                returnKeyType="done"
                placeholder="e.g. Classroom Management"
                placeholderTextColor="rgba(61,73,69,0.7)"
                style={styles.input}
                editable={!saving}
              />
              <ActionButton
                title={saving ? "Adding..." : "Add"}
                icon="add"
                onPress={() => void handleAdd()}
                variant="primary"
                loading={saving}
                disabled={saving || !label.trim()}
                compact
              />
            </View>
          </View>
        )
      }
    >
      {confirmCategory ? (
        <InlineConfirmCard
          message={`Delete the "${confirmCategory.label}" rating category? Existing scores are kept.`}
          loading={deleting}
          onConfirm={() => void handleDelete()}
          onCancel={() => setConfirmCategory(null)}
        />
      ) : (
        <View style={{ gap: 18 }}>
          <View style={{ gap: 8 }}>
            {items.length === 0 ? (
              <Text style={styles.emptyText}>
                No rating categories yet. Add one below.
              </Text>
            ) : (
              items.map((category) => (
                <View key={category.id} style={styles.itemRow}>
                  <Text style={styles.itemLabel}>{category.label}</Text>
                  <TouchableOpacity
                    onPress={() => setConfirmCategory(category)}
                    hitSlop={8}
                    accessibilityLabel={`Delete ${category.label}`}
                  >
                    <MaterialIcons
                      name="delete"
                      size={19}
                      color={OBS.onSurfaceVariant}
                    />
                  </TouchableOpacity>
                </View>
              ))
            )}
          </View>
          <Text style={styles.hint}>
            Removing a category hides it from new and existing records, but previously submitted
            scores are retained.
          </Text>
        </View>
      )}
    </WebModal>
  );
}

const styles = StyleSheet.create({
  addLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: OBS.onSurfaceVariant,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  addRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  input: {
    flex: 1,
    minHeight: 40,
    borderWidth: 1,
    borderColor: OBS.outlineVariant,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: OBS.onSurface,
    backgroundColor: "#ffffff",
  },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.25)",
    backgroundColor: OBS.surfaceContainerLowest,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  itemLabel: { flex: 1, fontSize: 13.5, fontWeight: "600", color: OBS.onSurface },
  emptyText: { fontSize: 13, color: OBS.onSurfaceVariant },
  hint: { fontSize: 11.5, lineHeight: 16, color: OBS.onSurfaceVariant },
});
