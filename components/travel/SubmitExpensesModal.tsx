import { TravelActionButton } from "@/components/travel/TravelActionButton";
import { TravelModalFooter } from "@/components/travel/TravelModalFooter";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { WebTextField } from "@/components/ui/FormFields";
import { WebModal } from "@/components/ui/WebModal";
import { useToast } from "@/context/ToastContext";
import { errorMessage } from "@/lib/format";
import {
  buildTravelExpenseFormData,
  completeExpenseLines,
  travelApi,
  validateTravelAmount,
  type PickedTravelFile,
  type TravelExpenseLineInput,
  type TravelRequest,
} from "@/lib/services/travel";
import { MaterialIcons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import React, { useState } from "react";
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

const EMPTY_LINE: TravelExpenseLineInput = {
  category: "",
  amount: "",
  description: "",
};

/** Submit Actual Expenses modal with multiple lines and multiple receipts. */
export function SubmitExpensesModal({
  request,
  onClose,
  onSubmitted,
}: {
  request: TravelRequest;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const toast = useToast();
  const [lines, setLines] = useState<TravelExpenseLineInput[]>([{ ...EMPTY_LINE }]);
  const [notes, setNotes] = useState("");
  const [files, setFiles] = useState<PickedTravelFile[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [removeIndex, setRemoveIndex] = useState<number | null>(null);

  const updateLine = (index: number, patch: Partial<TravelExpenseLineInput>) => {
    setLines((current) =>
      current.map((line, lineIndex) =>
        lineIndex === index ? { ...line, ...patch } : line,
      ),
    );
  };

  const removeLine = (index: number) => {
    setLines((current) => current.filter((_, lineIndex) => lineIndex !== index));
  };

  const requestRemoveLine = (index: number) => {
    const line = lines[index];
    const hasContent = Boolean(line?.category || line?.amount || line?.description);
    if (hasContent) {
      setRemoveIndex(index);
      return;
    }
    removeLine(index);
  };

  const pickReceipts = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        multiple: true,
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.length) return;
      const nextFiles: PickedTravelFile[] = picked.assets.map((asset) => ({
        uri: asset.uri,
        name: asset.name || "receipt",
        type: asset.mimeType || "application/octet-stream",
      }));
      setFiles((current) => [...current, ...nextFiles]);
    } catch (error) {
      toast.error(errorMessage(error, "Could not open the file picker."));
    }
  };

  const submit = async () => {
    const validDetails = completeExpenseLines(lines);
    if (validDetails.length === 0) {
      toast.error("Add at least one expense line with a category and amount.");
      return;
    }
    for (const item of validDetails) {
      const message = validateTravelAmount(item.amount, {
        required: true,
        min: 0.01,
      });
      if (message) {
        toast.error(message);
        return;
      }
    }

    setSubmitting(true);
    try {
      const formData = buildTravelExpenseFormData(validDetails, notes, files);
      await travelApi.submitExpense(request.id, formData);
      setSubmitting(false);
      toast.success("Expense submitted!");
      onSubmitted();
      onClose();
    } catch (error) {
      setSubmitting(false);
      toast.error(errorMessage(error, "Failed to submit expense"));
    }
  };

  return (
    <>
      <WebModal
        visible
        title="Submit Actual Expenses"
        subtitle={`Trip to ${request.destination || "destination"}`}
        icon="receipt-long"
        onClose={onClose}
        footer={
          <TravelModalFooter
            onCancel={onClose}
            onSubmit={() => void submit()}
            submitTitle={submitting ? "Submitting..." : "Submit Expenses"}
            loading={submitting}
          />
        }
      >
        <View style={styles.itemsHeader}>
          <Text style={styles.groupLabel}>EXPENSE ITEMS</Text>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() =>
              setLines((current) => [...current, { ...EMPTY_LINE }])
            }
          >
            <Text style={styles.addText}>+ Add Item</Text>
          </TouchableOpacity>
        </View>

        {lines.map((line, index) => (
          <View key={index} style={styles.lineRow}>
            <View style={{ flex: 1 }}>
              <WebTextField
                compact
                placeholder="Category"
                value={line.category}
                onChangeText={(category) => updateLine(index, { category })}
                containerStyle={{ marginBottom: 6 }}
              />
              <View style={styles.lineBottom}>
                <WebTextField
                  compact
                  placeholder="Amount"
                  keyboardType="decimal-pad"
                  value={line.amount}
                  onChangeText={(amount) => updateLine(index, { amount })}
                  containerStyle={[styles.halfField, { marginBottom: 0 }]}
                />
                <WebTextField
                  compact
                  placeholder="Description"
                  value={line.description}
                  onChangeText={(description) =>
                    updateLine(index, { description })
                  }
                  containerStyle={[styles.halfField, { marginBottom: 0 }]}
                />
              </View>
            </View>
            {lines.length > 1 ? (
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => requestRemoveLine(index)}
                style={styles.deleteLine}
                hitSlop={8}
                accessibilityLabel="Remove expense item"
              >
                <MaterialIcons name="delete-outline" size={21} color="#ef4444" />
              </TouchableOpacity>
            ) : null}
          </View>
        ))}

        <WebTextField
          label="Notes (optional)"
          value={notes}
          onChangeText={setNotes}
          multiline
        />

        <Text style={styles.groupLabel}>UPLOAD RECEIPTS</Text>
        <TravelActionButton
          title={files.length > 0 ? "Add More Files" : "Choose Files"}
          icon="attach-file"
          variant="outline"
          onPress={() => void pickReceipts()}
          style={styles.pickButton}
        />
        {files.length > 0 ? (
          <View style={styles.chips}>
            {files.map((file, index) => (
              <View key={`${file.uri}-${index}`} style={styles.chip}>
                <Text style={styles.chipText} numberOfLines={1}>
                  {file.name}
                </Text>
                <TouchableOpacity
                  activeOpacity={0.75}
                  onPress={() =>
                    setFiles((current) =>
                      current.filter((_, fileIndex) => fileIndex !== index),
                    )
                  }
                  hitSlop={8}
                  accessibilityLabel={`Remove ${file.name}`}
                >
                  <MaterialIcons name="close" size={13} color="#b91c1c" />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        ) : null}
      </WebModal>

      {removeIndex !== null ? (
        <ConfirmDialog
          visible
          title="Remove Expense Item"
          message="Remove this expense line from the claim?"
          confirmText="Remove"
          variant="danger"
          onConfirm={() => {
            removeLine(removeIndex);
            setRemoveIndex(null);
          }}
          onClose={() => setRemoveIndex(null)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  itemsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  groupLabel: {
    fontSize: 11,
    fontWeight: "800",
    color: "#3d4945",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    marginBottom: 6,
  },
  addText: { fontSize: 12, fontWeight: "700", color: "#006857" },
  lineRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginBottom: 10,
  },
  lineBottom: { flexDirection: "row", gap: 6 },
  halfField: { flex: 1 },
  deleteLine: { marginTop: 8, padding: 2 },
  pickButton: { alignSelf: "flex-start" },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 10,
  },
  chip: {
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#eff6ff",
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  chipText: {
    maxWidth: 190,
    fontSize: 12,
    color: "#1d4ed8",
    fontWeight: "600",
  },
});
