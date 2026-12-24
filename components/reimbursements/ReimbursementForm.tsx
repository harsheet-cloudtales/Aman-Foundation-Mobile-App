import {
  FormSection,
  WebDateField,
  WebSelectField,
  WebTextField,
} from "@/components/ui/FormFields";
import { ErrorNotice, UI } from "@/components/ui/kit";
import { todayInput } from "@/lib/format";
import {
  expenseDateToInput,
  validateClaimItem,
  validateReceiptSelection,
} from "@/lib/reimbursements/rules";
import {
  REIMBURSEMENT_CATEGORIES,
  type Reimbursement,
  type ReimbursementFormItem,
  type ReimbursementFormValues,
} from "@/lib/services/reimbursements";
import { MaterialIcons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import React, {
  forwardRef,
  useImperativeHandle,
  useState,
} from "react";
import {
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

export type PickedFile = {
  uri: string;
  name: string;
  type: string;
  size?: number | null;
};

export interface DefaultBankDetails {
  bankName?: string | null;
  bankAccountNo?: string | null;
  bankIfsc?: string | null;
}

export interface ReimbursementFormHandle {
  submit: () => void;
}

interface FormRow {
  key: string;
  expenseDate: string;
  category: string;
  description: string;
  amount: string;
  existingReceiptFiles: string[];
  files: PickedFile[];
}

interface Props {
  initial?: Reimbursement | null;
  defaultBank?: DefaultBankDetails | null;
  error?: string | null;
  onSubmit: (
    values: ReimbursementFormValues,
    files: Record<number, PickedFile[]>,
  ) => void;
}

let rowSequence = 0;
function nextKey() {
  rowSequence += 1;
  return `expense-line-${Date.now()}-${rowSequence}`;
}

function makeRow(overrides: Partial<FormRow> = {}): FormRow {
  return {
    key: nextKey(),
    expenseDate: todayInput(),
    category: "Travel",
    description: "",
    amount: "",
    existingReceiptFiles: [],
    files: [],
    ...overrides,
  };
}

function rowsFromInitial(initial?: Reimbursement | null): FormRow[] {
  if (!initial?.items?.length) return [makeRow()];
  return initial.items.map((item) => ({
    key: item.id || nextKey(),
    expenseDate: expenseDateToInput(item.expenseDate),
    category: item.category || "",
    description: item.description || "",
    amount: String(item.amount ?? ""),
    existingReceiptFiles: Array.isArray(item.receiptFiles)
      ? item.receiptFiles.filter(
          (value): value is string => typeof value === "string" && Boolean(value),
        )
      : [],
    files: [],
  }));
}

const ReimbursementForm = forwardRef<ReimbursementFormHandle, Props>(
  function ReimbursementForm({ initial, defaultBank, error, onSubmit }, ref) {
    const [title, setTitle] = useState(initial?.title || "");
    const [purpose, setPurpose] = useState(initial?.purpose || "");
    const [notes, setNotes] = useState(initial?.notes || "");
    const [bankName, setBankName] = useState(
      initial?.bankName || defaultBank?.bankName || "",
    );
    const [bankAccountNo, setBankAccountNo] = useState(
      initial?.bankAccountNo || defaultBank?.bankAccountNo || "",
    );
    const [bankIfsc, setBankIfsc] = useState(
      initial?.bankIfsc || defaultBank?.bankIfsc || "",
    );
    const [rows, setRows] = useState<FormRow[]>(() => rowsFromInitial(initial));

    const updateRow = (index: number, patch: Partial<FormRow>) => {
      setRows((current) =>
        current.map((row, rowIndex) =>
          rowIndex === index ? { ...row, ...patch } : row,
        ),
      );
    };

    const addRow = () => {
      if (rows.length >= 50) {
        Alert.alert(
          "Expense line limit",
          "A claim can contain at most 50 expense lines.",
        );
        return;
      }
      setRows((current) => [...current, makeRow()]);
    };

    const removeRow = (index: number) => {
      if (rows.length === 1) return;
      const target = rows[index];
      const hasContent = Boolean(
        target.description.trim() ||
          target.amount ||
          target.files.length ||
          target.existingReceiptFiles.length,
      );
      if (!hasContent) {
        setRows((current) =>
          current.filter((_, rowIndex) => rowIndex !== index),
        );
        return;
      }
      Alert.alert(
        "Remove Expense Line",
        `Remove expense line ${index + 1}? Any details and receipts on this line will be discarded.`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Remove",
            style: "destructive",
            onPress: () =>
              setRows((current) =>
                current.filter((_, rowIndex) => rowIndex !== index),
              ),
          },
        ],
      );
    };

    const pickReceipts = async (index: number) => {
      try {
        const picked = await DocumentPicker.getDocumentAsync({
          multiple: true,
          copyToCacheDirectory: true,
          type: [
            "application/pdf",
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/heic",
            "image/heif",
          ],
        });
        if (picked.canceled || !picked.assets?.length) return;

        const valid: PickedFile[] = [];
        let firstError: string | null = null;
        picked.assets.forEach((asset) => {
          const candidate = {
            uri: asset.uri,
            name: asset.name || "receipt",
            type: asset.mimeType || "application/octet-stream",
            size: asset.size ?? null,
          };
          const validationError = validateReceiptSelection(candidate);
          if (validationError) {
            if (!firstError) firstError = validationError;
            return;
          }
          valid.push(candidate);
        });

        if (valid.length) {
          setRows((current) =>
            current.map((row, rowIndex) =>
              rowIndex === index
                ? { ...row, files: [...row.files, ...valid] }
                : row,
            ),
          );
        }
        if (firstError) Alert.alert("Receipt not attached", firstError);
      } catch {
        Alert.alert(
          "Could not select receipts",
          "The device file picker could not be opened. Please try again.",
        );
      }
    };

    const removeNewFile = (index: number, fileIndex: number) => {
      setRows((current) =>
        current.map((row, rowIndex) =>
          rowIndex === index
            ? {
                ...row,
                files: row.files.filter(
                  (_, currentFileIndex) => currentFileIndex !== fileIndex,
                ),
              }
            : row,
        ),
      );
    };

    const removeExistingFile = (index: number, fileIndex: number) => {
      Alert.alert(
        "Remove Receipt",
        "Remove this receipt from the claim? The file will be detached when you save.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Remove",
            style: "destructive",
            onPress: () =>
              setRows((current) =>
                current.map((row, rowIndex) =>
                  rowIndex === index
                    ? {
                        ...row,
                        existingReceiptFiles: row.existingReceiptFiles.filter(
                          (_, currentFileIndex) =>
                            currentFileIndex !== fileIndex,
                        ),
                      }
                    : row,
                ),
              ),
          },
        ],
      );
    };

    const submit = () => {
      if (!title.trim()) {
        Alert.alert("Missing title", "Enter a title for this claim.");
        return;
      }
      if (!rows.length) {
        Alert.alert("No expense lines", "Add at least one expense line.");
        return;
      }
      if (rows.length > 50) {
        Alert.alert(
          "Expense line limit",
          "A claim can contain at most 50 expense lines.",
        );
        return;
      }

      const values: ReimbursementFormValues = {
        title: title.trim(),
        purpose,
        notes,
        bankName,
        bankAccountNo,
        bankIfsc,
        items: [],
      };
      const files: Record<number, PickedFile[]> = {};

      for (let index = 0; index < rows.length; index += 1) {
        const row = rows[index];
        const formItem: ReimbursementFormItem = {
          expenseDate: row.expenseDate,
          category: row.category,
          description: row.description.trim(),
          amount: row.amount,
          existingReceiptFiles: row.existingReceiptFiles,
        };
        const validationError = validateClaimItem(formItem, index);
        if (validationError) {
          Alert.alert("Check expense line", validationError);
          return;
        }
        values.items.push(formItem);
        if (row.files.length) files[index] = row.files;
      }

      onSubmit(values, files);
    };

    useImperativeHandle(ref, () => ({ submit }));

    const total = rows.reduce(
      (sum, row) => sum + (Number.parseFloat(row.amount) || 0),
      0,
    );

    return (
      <View>
        {error ? <ErrorNotice message={error} /> : null}

        <FormSection title="Claim Details">
          <WebTextField
            label="Claim Title"
            required
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. Field visit expenses - October"
          />
          <WebTextField
            label="Purpose / Justification"
            value={purpose}
            onChangeText={setPurpose}
            multiline
            placeholder="What was this expense for?"
          />
          <WebTextField
            label="Additional Notes"
            value={notes}
            onChangeText={setNotes}
            multiline
            placeholder="Anything the approver should know..."
          />
        </FormSection>

        <FormSection title="Expense Lines">
          <View style={styles.sectionHeader}>
            <Text style={[styles.help, { marginBottom: 0 }]}>
              Add each expense separately. Receipts are optional.
            </Text>
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={addRow}
              style={styles.addLineButton}
            >
              <MaterialIcons name="add" size={16} color="#006857" />
              <Text style={styles.addLineText}>Add Expense Line</Text>
            </TouchableOpacity>
          </View>

          {rows.map((row, index) => (
            <View key={row.key} style={styles.item}>
              <View style={styles.itemHeader}>
                <Text style={styles.itemTitle}>Expense Line {index + 1}</Text>
                {rows.length > 1 ? (
                  <TouchableOpacity
                    onPress={() => removeRow(index)}
                    hitSlop={8}
                    accessibilityLabel={`Remove expense line ${index + 1}`}
                  >
                    <MaterialIcons
                      name="delete-outline"
                      size={21}
                      color="#e11d48"
                    />
                  </TouchableOpacity>
                ) : null}
              </View>

              <WebDateField
                label="Date"
                required
                value={row.expenseDate}
                onChange={(value) => updateRow(index, { expenseDate: value })}
                max={todayInput()}
                placeholder="dd-mm-yyyy"
                compact
              />
              <WebSelectField
                label="Category"
                required
                value={row.category}
                options={REIMBURSEMENT_CATEGORIES.map((category) => ({
                  label: category,
                  value: category,
                }))}
                onChange={(category) => updateRow(index, { category })}
                placeholder="Select category"
                compact
              />
              <WebTextField
                label="Description"
                required
                value={row.description}
                onChangeText={(description) =>
                  updateRow(index, { description })
                }
                placeholder="e.g. Auto fare from centre to school"
                compact
              />
              <WebTextField
                label="Amount (₹)"
                required
                value={row.amount}
                onChangeText={(amount) => updateRow(index, { amount })}
                keyboardType="decimal-pad"
                placeholder="0"
                compact
              />

              <Text style={styles.receiptsLabel}>Receipts (optional)</Text>
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => void pickReceipts(index)}
                style={styles.attachButton}
              >
                <MaterialIcons name="attach-file" size={16} color="#006857" />
                <Text style={styles.attachText}>Attach Receipts</Text>
              </TouchableOpacity>

              {row.existingReceiptFiles.length > 0 || row.files.length > 0 ? (
                <View style={styles.chips}>
                  {row.existingReceiptFiles.map((_, fileIndex) => (
                    <View
                      key={`existing-${row.key}-${fileIndex}`}
                      style={[styles.chip, styles.existingChip]}
                    >
                      <MaterialIcons
                        name="receipt-long"
                        size={13}
                        color={UI.primary}
                      />
                      <Text style={[styles.chipText, { color: UI.primary }]}>
                        Existing receipt {fileIndex + 1}
                      </Text>
                      <TouchableOpacity
                        onPress={() => removeExistingFile(index, fileIndex)}
                        hitSlop={6}
                        accessibilityLabel={`Remove existing receipt ${fileIndex + 1}`}
                      >
                        <MaterialIcons
                          name="close"
                          size={15}
                          color={UI.danger}
                        />
                      </TouchableOpacity>
                    </View>
                  ))}
                  {row.files.map((file, fileIndex) => (
                    <View
                      key={`new-${row.key}-${file.name}-${fileIndex}`}
                      style={styles.chip}
                    >
                      <MaterialIcons
                        name="attach-file"
                        size={13}
                        color={UI.muted}
                      />
                      <Text style={styles.chipText} numberOfLines={1}>
                        {file.name}
                      </Text>
                      <TouchableOpacity
                        onPress={() => removeNewFile(index, fileIndex)}
                        hitSlop={6}
                        accessibilityLabel={`Remove ${file.name}`}
                      >
                        <MaterialIcons
                          name="close"
                          size={15}
                          color={UI.danger}
                        />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          ))}

          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>TOTAL CLAIM</Text>
            <Text style={styles.totalValue}>
              ₹{total.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
            </Text>
          </View>
        </FormSection>

        <FormSection title="Bank Details" last>
          <Text style={styles.help}>
            Used by the approver when reimbursing you. Pre-filled from your
            profile.
          </Text>
          <WebTextField
            label="Bank Name"
            value={bankName}
            onChangeText={setBankName}
          />
          <WebTextField
            label="Account Number"
            value={bankAccountNo}
            onChangeText={setBankAccountNo}
            keyboardType="number-pad"
          />
          <WebTextField
            label="IFSC"
            value={bankIfsc}
            onChangeText={(value) => setBankIfsc(value.toUpperCase())}
            autoCapitalize="characters"
          />
        </FormSection>
      </View>
    );
  },
);

export default ReimbursementForm;

const styles = StyleSheet.create({
  help: {
    fontSize: 12,
    color: "#64748b",
    lineHeight: 18,
    marginBottom: 12,
  },
  sectionHeader: {
    flexDirection: "column",
    alignItems: "flex-start",
    gap: 8,
    marginBottom: 12,
  },
  addLineButton: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    borderWidth: 1,
    borderColor: "#bccac4",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "#ffffff",
  },
  addLineText: { fontSize: 12, fontWeight: "700", color: "#006857" },
  item: {
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    backgroundColor: "#f8fafc",
  },
  itemHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  itemTitle: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.7,
    textTransform: "uppercase",
    color: "#64748b",
  },
  receiptsLabel: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#334155",
    marginBottom: 6,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  attachButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    borderWidth: 1,
    borderColor: "#bccac4",
    borderRadius: 8,
    paddingVertical: 9,
    backgroundColor: "#ffffff",
  },
  attachText: { fontSize: 12.5, fontWeight: "700", color: "#006857" },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
    marginTop: 9,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    maxWidth: "100%",
    borderWidth: 1,
    borderColor: "#dbe3ea",
    backgroundColor: "#ffffff",
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  existingChip: {
    borderColor: "rgba(0,104,87,0.25)",
    backgroundColor: "rgba(0,104,87,0.06)",
  },
  chipText: {
    fontSize: 11,
    fontWeight: "600",
    color: UI.text,
    maxWidth: 170,
  },
  totalRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 12,
    marginTop: 2,
    backgroundColor: "#f8fafc",
  },
  totalLabel: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.6,
    color: "#64748b",
  },
  totalValue: { fontSize: 19, fontWeight: "800", color: "#191c1d" },
});
