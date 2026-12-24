import { MaterialIcons } from "@expo/vector-icons";
import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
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
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { WebSelectField } from "@/components/ui/FormFields";
import { refreshLivelihoodTypes } from "@/hooks/useLivelihoodTypes";
import { errorMessage } from "@/lib/format";
import {
  livelihoodApi,
  type LivelihoodType,
  type LivelihoodTypeInput,
} from "@/lib/services/livelihood";
import { UI } from "@/components/ui/kit";
import {
  FormError,
  IconButton,
  ModalFooter,
  PillButton,
  Tag,
  ToastBanner,
  useTransientToast,
  type ToastTone,
} from "./ui";

type TypeCategory = "FARM" | "NON_FARM";
type FormRow = Record<string, string>;

const FIELD_TYPES = [
  { value: "text", label: "text" },
  { value: "number", label: "number" },
  { value: "select", label: "select" },
  { value: "textarea", label: "textarea" },
];
const COLUMN_TYPES = [
  { value: "text", label: "text" },
  { value: "number", label: "number" },
  { value: "currency", label: "currency" },
  { value: "badge", label: "badge" },
];
const AGGREGATES = [
  { value: "sum", label: "sum" },
  { value: "avg", label: "avg" },
];
const FORMATS = [
  { value: "", label: "No format" },
  { value: "currency", label: "currency" },
  { value: "percent", label: "percent" },
];

function rowsFromType(type?: LivelihoodType | null) {
  return {
    fields: (type?.fields || []).map((field) => ({
      name: field.name || "",
      label: field.label || "",
      type: field.type || "text",
      unit: field.unit || "",
      step: field.step || "",
      optionsText: (field.options || []).join(", "),
    })) as FormRow[],
    columns: (type?.tableColumns || []).map((column) => ({
      key: column.key || "",
      label: column.label || "",
      type: column.type || "text",
      unit: column.unit || "",
    })) as FormRow[],
    kpis: (type?.kpiCards || []).map((kpi) => ({
      key: kpi.key || "",
      label: kpi.label || "",
      aggregate: kpi.aggregate || "sum",
      format: kpi.format || "",
      unit: kpi.unit || "",
      icon: kpi.icon || "",
    })) as FormRow[],
  };
}

interface TypeEditorHandle {
  submit: () => void;
}

function EditorLabel({ label }: { label: string }) {
  return <Text style={styles.rowLabel}>{label}</Text>;
}

function EditorSection({
  title,
  hint,
  addLabel,
  onAdd,
  children,
}: {
  title: string;
  hint: string;
  addLabel?: string;
  onAdd?: () => void;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.editorSection}>
      <View style={styles.editorSectionHeader}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.sectionTitle}>{title}</Text>
          <Text style={styles.sectionHint}>{hint}</Text>
        </View>
        {onAdd && addLabel ? (
          <PillButton label={addLabel} icon="add" variant="ghost" small onPress={onAdd} />
        ) : null}
      </View>
      <View style={{ marginTop: 10 }}>{children}</View>
    </View>
  );
}

export function ManageTypesModal({
  visible,
  category,
  onClose,
  onChanged,
  notify,
}: {
  visible: boolean;
  category: TypeCategory;
  onClose: () => void;
  onChanged: () => void;
  notify: (message: string, tone?: ToastTone) => void;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [items, setItems] = useState<LivelihoodType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"list" | "editor">("list");
  const [editing, setEditing] = useState<LivelihoodType | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editorSaving, setEditorSaving] = useState(false);
  const editorRef = useRef<TypeEditorHandle>(null);
  const { toast: localToast, notify: localNotify, clear: clearLocalToast } = useTransientToast();
  const announce = useCallback(
    (message: string, tone: ToastTone = "info") => {
      localNotify(message, tone);
      notify(message, tone);
    },
    [localNotify, notify],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await livelihoodApi.listTypes(category));
    } catch (err) {
      setError(errorMessage(err, "Failed to load types"));
    } finally {
      setLoading(false);
    }
  }, [category]);

  useEffect(() => {
    if (!visible) return;
    setView("list");
    setEditing(null);
    setEditorSaving(false);
    void load();
  }, [visible, load]);

  const afterChange = useCallback(async () => {
    await refreshLivelihoodTypes().catch(() => undefined);
    onChanged();
  }, [onChanged]);

  const closeEditor = () => {
    setView("list");
    setEditing(null);
    setEditorSaving(false);
  };

  const handleSaved = async (saved: LivelihoodType) => {
    setItems((prev) => {
      const exists = prev.some((item) => item.id === saved.id);
      return exists ? prev.map((item) => (item.id === saved.id ? saved : item)) : [...prev, saved];
    });
    closeEditor();
    await afterChange();
  };

  const toggleActive = async (type: LivelihoodType) => {
    setBusyId(type.id);
    try {
      const updated = await livelihoodApi.updateType(type.id, { active: !type.active });
      setItems((prev) => prev.map((item) => (item.id === type.id ? updated : item)));
      announce(updated.active ? "Type activated!" : "Type deactivated!", "success");
      await afterChange();
    } catch (err) {
      announce(errorMessage(err, "Failed to update type"), "error");
    } finally {
      setBusyId(null);
    }
  };

  const modalTitle = `Manage ${category === "FARM" ? "Farm" : "Non-Farm"} Types`;
  const overlayTop = Math.max(48, insets.top + 16);
  const cardMaxHeight = Math.min(Math.round(height * 0.88), height - overlayTop - 16);

  return (
    <>
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={onClose}
        statusBarTranslucent
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={{ flex: 1 }}
        >
          <View style={[styles.overlayRoot, { paddingTop: overlayTop }]}>
            <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
          <View style={[styles.modalCard, { maxHeight: cardMaxHeight }]}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.modalTitle}>{modalTitle}</Text>
                <Text style={styles.modalSubtitle}>
                  Add, edit, or deactivate the program types available for this category.
                </Text>
              </View>
              <TouchableOpacity onPress={onClose} style={styles.headerClose} hitSlop={8} accessibilityLabel="Close dialog">
                <MaterialIcons name="close" size={24} color="#3d4945" />
              </TouchableOpacity>
            </View>

            {localToast ? (
              <View style={styles.toastHost}>
                <ToastBanner toast={localToast} onClose={clearLocalToast} />
              </View>
            ) : null}

            <ScrollView
              style={styles.modalScroll}
              contentContainerStyle={styles.modalBody}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {view === "editor" ? (
                <TypeEditor
                  ref={editorRef}
                  category={category}
                  initial={editing}
                  onCancel={closeEditor}
                  onSaved={handleSaved}
                  notify={announce}
                  onSavingChange={setEditorSaving}
                />
              ) : (
                <>
                  <View style={{ flexDirection: "row", justifyContent: "flex-end", marginBottom: 16 }}>
                    <PillButton
                      label="Add Type"
                      icon="add"
                      style={{
                        backgroundColor: category === "FARM" ? "#047857" : "#d97706",
                        borderColor: category === "FARM" ? "#047857" : "#d97706",
                      }}
                      onPress={() => {
                        setEditing(null);
                        setEditorSaving(false);
                        setView("editor");
                      }}
                    />
                  </View>
                  <FormError message={error} />
                  {loading ? (
                    <View style={{ paddingVertical: 32, alignItems: "center" }}>
                      <ActivityIndicator color={UI.primary} />
                    </View>
                  ) : items.length === 0 ? (
                    <Text style={styles.emptyList}>
                      No types yet. Click &ldquo;Add Type&rdquo; to create one.
                    </Text>
                  ) : (
                    <View style={{ gap: 8 }}>
                      {items.map((type) => (
                        <View key={type.id} style={[styles.typeRowCard, !type.active && { opacity: 0.6 }]}>
                          <MaterialIcons
                            name={(type.icon || "category") as never}
                            size={22}
                            color={category === "FARM" ? "#059669" : "#d97706"}
                            style={{ marginTop: 2 }}
                          />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                              <Text style={styles.typeName}>{type.label}</Text>
                              {!type.active ? <Tag label="Inactive" bg="#e2e8f0" color="#475569" tiny /> : null}
                            </View>
                            <Text style={styles.typeKey}>{type.key}</Text>
                            {type.description ? (
                              <Text style={styles.typeDesc} numberOfLines={1}>
                                {type.description}
                              </Text>
                            ) : null}
                          </View>
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 0 }}>
                            <IconButton
                              icon="edit"
                              color="#94a3b8"
                              accessibilityLabel="Edit type"
                              onPress={() => {
                                setEditing(type);
                                setEditorSaving(false);
                                setView("editor");
                              }}
                            />
                            <IconButton
                              icon={type.active ? "block" : "restart-alt"}
                              color="#94a3b8"
                              accessibilityLabel={type.active ? "Deactivate type" : "Reactivate type"}
                              disabled={busyId === type.id}
                              onPress={() => void toggleActive(type)}
                            />
                          </View>
                        </View>
                      ))}
                    </View>
                  )}
                  <Text style={styles.footnote}>
                    Deactivating a type hides it from new programs but existing programs keep working.
                  </Text>
                </>
              )}
            </ScrollView>

            {view === "editor" ? (
              <View style={styles.modalFooterWrap}>
                <ModalFooter>
                  <PillButton label="Cancel" variant="secondary" onPress={closeEditor} />
                  <PillButton
                    label={editorSaving ? "Saving..." : editing ? "Save Changes" : "Create Type"}
                    loading={editorSaving}
                    disabled={editorSaving}
                    onPress={() => editorRef.current?.submit()}
                  />
                </ModalFooter>
              </View>
            ) : null}
          </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const TypeEditor = forwardRef<
  TypeEditorHandle,
  {
    category: TypeCategory;
    initial: LivelihoodType | null;
    onCancel: () => void;
    onSaved: (type: LivelihoodType) => void;
    notify: (message: string, tone?: ToastTone) => void;
    onSavingChange: (saving: boolean) => void;
  }
>(function TypeEditor({ category, initial, onCancel, onSaved, notify, onSavingChange }, ref) {
  const isEdit = Boolean(initial);
  const initialRows = rowsFromType(initial);
  const [label, setLabel] = useState(initial?.label || "");
  const [icon, setIcon] = useState(initial?.icon || "");
  const [description, setDescription] = useState(initial?.description || "");
  const [targetUnit, setTargetUnit] = useState(initial?.programTargetUnit || "");
  const [fields, setFields] = useState<FormRow[]>(initialRows.fields);
  const [eventTypes, setEventTypes] = useState<string[]>(initial?.eventTypes || []);
  const [eventInput, setEventInput] = useState("");
  const [columns, setColumns] = useState<FormRow[]>(initialRows.columns);
  const [kpis, setKpis] = useState<FormRow[]>(initialRows.kpis);
  const [error, setError] = useState<string | null>(null);
  const [pendingRemove, setPendingRemove] = useState<(() => void) | null>(null);
  const savingRef = useRef(false);

  const requestRemove = (action: () => void) => setPendingRemove(() => action);

  const patchRow = (
    setter: React.Dispatch<React.SetStateAction<FormRow[]>>,
    index: number,
    patch: FormRow,
  ) => {
    setter((prev) => prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)));
  };

  const addEventType = () => {
    const value = eventInput.trim();
    if (!value) return;
    if (!eventTypes.some((item) => item.toLowerCase() === value.toLowerCase())) {
      setEventTypes((prev) => [...prev, value]);
    }
    setEventInput("");
  };

  const submit = async () => {
    if (savingRef.current) return;
    setError(null);
    if (!label.trim()) {
      setError("Type label is required");
      notify("Type label is required", "error");
      return;
    }
    for (const field of fields) {
      if (!field.label?.trim() || !field.name?.trim()) {
        setError("Every field needs a name and a label");
        notify("Every field needs a name and a label", "error");
        return;
      }
      if (field.type === "select" && !(field.optionsText || "").trim()) {
        setError(`Field "${field.label.trim()}" needs at least one option`);
        notify(`Field "${field.label.trim()}" needs at least one option`, "error");
        return;
      }
    }
    const payload: LivelihoodTypeInput = {
      category,
      label: label.trim(),
      icon: icon.trim() || "category",
      description: description.trim(),
      programTargetUnit: targetUnit.trim(),
      fields: fields.map((field) => {
        const out: LivelihoodTypeInput["fields"][number] = {
          name: field.name.trim(),
          label: field.label.trim(),
          type: (field.type || "text") as "text" | "number" | "select" | "textarea",
        };
        if (field.step) out.step = field.step;
        if (field.unit) out.unit = field.unit;
        if (out.type === "select") {
          out.options = (field.optionsText || "")
            .split(",")
            .map((option) => option.trim())
            .filter(Boolean);
        }
        return out;
      }),
      eventTypes: eventTypes.map((item) => item.trim()).filter(Boolean),
      tableColumns: columns
        .filter((column) => column.key?.trim() && column.label?.trim())
        .map((column) => {
          const out: LivelihoodTypeInput["tableColumns"][number] = {
            key: column.key.trim(),
            label: column.label.trim(),
            type: (column.type || "text") as "text" | "number" | "currency" | "badge",
          };
          if (column.unit) out.unit = column.unit;
          return out;
        }),
      kpiCards: kpis
        .filter((kpi) => kpi.key?.trim() && kpi.label?.trim())
        .map((kpi) => {
          const out: LivelihoodTypeInput["kpiCards"][number] = {
            key: kpi.key.trim(),
            label: kpi.label.trim(),
            aggregate: (kpi.aggregate || "sum") as "sum" | "avg",
          };
          if (kpi.format) out.format = kpi.format as "currency" | "percent";
          if (kpi.unit) out.unit = kpi.unit;
          if (kpi.icon) out.icon = kpi.icon;
          return out;
        }),
    };

    savingRef.current = true;
    onSavingChange(true);
    try {
      const saved =
        isEdit && initial
          ? await livelihoodApi.updateType(initial.id, payload)
          : await livelihoodApi.createType(payload);
      notify(isEdit ? "Type updated!" : "Type added!", "success");
      onSaved(saved);
    } catch (err) {
      const message = errorMessage(err, "An error occurred while saving the type");
      setError(message);
      notify(message, "error");
    } finally {
      savingRef.current = false;
      onSavingChange(false);
    }
  };

  useImperativeHandle(ref, () => ({ submit: () => void submit() }));

  return (
    <View>
      <TouchableOpacity onPress={onCancel} style={styles.editorBack} activeOpacity={0.7}>
        <MaterialIcons name="arrow-back" size={14} color="#64748b" />
        <Text style={{ fontSize: 12, fontWeight: "700", color: "#64748b", letterSpacing: 1 }}>BACK TO TYPES</Text>
      </TouchableOpacity>
      <FormError message={error} />

      <View style={styles.formField}>
        <Text style={styles.topLabel}>Type Label *</Text>
        <TextInput
          value={label}
          onChangeText={setLabel}
          placeholder="e.g. Millets Cultivation"
          placeholderTextColor="#94a3b8"
          style={styles.input}
        />
      </View>

      <View style={styles.formField}>
        <Text style={styles.topLabel}>Icon (Material Symbol)</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <TextInput
            value={icon}
            onChangeText={setIcon}
            placeholder="e.g. agriculture"
            placeholderTextColor="#94a3b8"
            autoCapitalize="none"
            style={[styles.input, { flex: 1 }]}
          />
          <MaterialIcons name={(icon || "category") as never} size={22} color="#3d4945" />
        </View>
      </View>

      <View style={styles.formField}>
        <Text style={styles.topLabel}>Description</Text>
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder="Short summary of this program type"
          placeholderTextColor="#94a3b8"
          multiline
          style={[styles.input, { minHeight: 66, textAlignVertical: "top" }]}
        />
      </View>

      <View style={styles.formField}>
        <Text style={styles.topLabel}>Target Unit</Text>
        <TextInput
          value={targetUnit}
          onChangeText={setTargetUnit}
          placeholder="e.g. Ha, goats, birds"
          placeholderTextColor="#94a3b8"
          style={styles.input}
        />
      </View>

      <View style={styles.formField}>
        <Text style={styles.topLabel}>Category</Text>
        <TextInput
          value={category === "FARM" ? "Farm" : "Non-Farm"}
          editable={false}
          style={[styles.input, { opacity: 0.6 }]}
        />
      </View>

      <EditorSection
        title="Enrollment Fields"
        hint="Fields captured when a participant is enrolled."
        addLabel="Add Field"
        onAdd={() =>
          setFields((prev) => [
            ...prev,
            { name: "", label: "", type: "text", step: "", unit: "", optionsText: "" },
          ])
        }
      >
        {fields.length === 0 ? (
          <Text style={styles.emptyItalic}>No fields yet.</Text>
        ) : (
          fields.map((field, index) => (
            <View key={index} style={styles.rowCard}>
              <View style={{ marginBottom: 8 }}>
                <EditorLabel label="Field Label" />
                <TextInput
                  value={field.label}
                  onChangeText={(value) => patchRow(setFields, index, { label: value })}
                  placeholder="e.g. Land Allotted"
                  placeholderTextColor="#94a3b8"
                  style={styles.input}
                />
              </View>
              <View style={{ marginBottom: 8 }}>
                <EditorLabel label="Field Key" />
                <TextInput
                  value={field.name}
                  onChangeText={(value) => patchRow(setFields, index, { name: value })}
                  placeholder="e.g. hectaresAllotted"
                  placeholderTextColor="#94a3b8"
                  autoCapitalize="none"
                  style={styles.input}
                />
              </View>
              <View style={{ marginBottom: 8 }}>
                <EditorLabel label="Type" />
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <WebSelectField
                      value={field.type}
                      options={FIELD_TYPES}
                      onChange={(value) => patchRow(setFields, index, { type: value })}
                      searchable={false}
                      compact
                      containerStyle={{ marginBottom: 0 }}
                    />
                  </View>
                  <IconButton
                    icon="delete"
                    color="#94a3b8"
                    onPress={() =>
                      requestRemove(() => setFields((prev) => prev.filter((_, idx) => idx !== index)))
                    }
                    accessibilityLabel="Remove field"
                  />
                </View>
              </View>
              <View style={{ marginBottom: 8 }}>
                <EditorLabel label="Unit" />
                <TextInput
                  value={field.unit || ""}
                  onChangeText={(value) => patchRow(setFields, index, { unit: value })}
                  placeholder="optional"
                  placeholderTextColor="#94a3b8"
                  style={styles.input}
                />
              </View>
              <View style={{ marginBottom: field.type === "select" ? 8 : 0 }}>
                <EditorLabel label="Step" />
                <TextInput
                  value={field.step || ""}
                  onChangeText={(value) => patchRow(setFields, index, { step: value })}
                  placeholder="e.g. 0.1"
                  placeholderTextColor="#94a3b8"
                  style={styles.input}
                />
              </View>
              {field.type === "select" ? (
                <View>
                  <EditorLabel label="Options (comma separated)" />
                  <TextInput
                    value={field.optionsText || ""}
                    onChangeText={(value) => patchRow(setFields, index, { optionsText: value })}
                    placeholder="Option A, Option B"
                    placeholderTextColor="#94a3b8"
                    style={styles.input}
                  />
                </View>
              ) : null}
            </View>
          ))
        )}
      </EditorSection>

      <EditorSection title="Event Types" hint="Options available when logging a program event.">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          {eventTypes.map((eventType, index) => (
            <View key={`${eventType}-${index}`} style={styles.chip}>
              <Text style={{ fontSize: 12, fontWeight: "600", color: UI.text }}>{eventType}</Text>
              <TouchableOpacity
                onPress={() =>
                  requestRemove(() => setEventTypes((prev) => prev.filter((_, idx) => idx !== index)))
                }
                hitSlop={6}
              >
                <MaterialIcons name="close" size={14} color="#3d4945" />
              </TouchableOpacity>
            </View>
          ))}
          {eventTypes.length === 0 ? <Text style={styles.emptyItalic}>No event types yet.</Text> : null}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 }}>
          <TextInput
            value={eventInput}
            onChangeText={setEventInput}
            placeholder="Add event type and press Enter"
            placeholderTextColor="#94a3b8"
            style={[styles.input, { flex: 1 }]}
            onSubmitEditing={addEventType}
            returnKeyType="done"
            blurOnSubmit={false}
          />
          <PillButton label="Add" variant="secondary" onPress={addEventType} />
        </View>
      </EditorSection>

      <EditorSection
        title="Table Columns"
        hint="Columns shown in the enrolled participants table."
        addLabel="Add Column"
        onAdd={() =>
          setColumns((prev) => [...prev, { key: "", label: "", type: "text", unit: "" }])
        }
      >
        {columns.length === 0 ? (
          <Text style={styles.emptyItalic}>No columns yet.</Text>
        ) : (
          columns.map((column, index) => (
            <View key={index} style={{ marginBottom: 10 }}>
              <View style={{ marginBottom: 6 }}>
                <EditorLabel label="Column Label" />
                <TextInput
                  value={column.label}
                  onChangeText={(value) => patchRow(setColumns, index, { label: value })}
                  placeholder="e.g. Est. Yield"
                  placeholderTextColor="#94a3b8"
                  style={styles.input}
                />
              </View>
              <View style={{ marginBottom: 6 }}>
                <EditorLabel label="Field Key" />
                <TextInput
                  value={column.key}
                  onChangeText={(value) => patchRow(setColumns, index, { key: value })}
                  placeholder="e.g. estimatedYieldTons"
                  placeholderTextColor="#94a3b8"
                  autoCapitalize="none"
                  style={styles.input}
                />
              </View>
              <View style={{ marginBottom: 6 }}>
                <EditorLabel label="Type" />
                <WebSelectField
                  value={column.type}
                  options={COLUMN_TYPES}
                  onChange={(value) => patchRow(setColumns, index, { type: value })}
                  searchable={false}
                  compact
                  containerStyle={{ marginBottom: 0 }}
                />
              </View>
              <View>
                <EditorLabel label="Unit" />
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <TextInput
                    value={column.unit || ""}
                    onChangeText={(value) => patchRow(setColumns, index, { unit: value })}
                    placeholder="optional"
                    placeholderTextColor="#94a3b8"
                    style={[styles.input, { flex: 1 }]}
                  />
                  <IconButton
                    icon="delete"
                    color="#94a3b8"
                    onPress={() =>
                      requestRemove(() => setColumns((prev) => prev.filter((_, idx) => idx !== index)))
                    }
                    accessibilityLabel="Remove column"
                  />
                </View>
              </View>
            </View>
          ))
        )}
      </EditorSection>

      <EditorSection
        title="KPI Cards"
        hint="Summary cards shown on the program page."
        addLabel="Add KPI"
        onAdd={() =>
          setKpis((prev) => [
            ...prev,
            { label: "", key: "", aggregate: "sum", format: "", unit: "", icon: "" },
          ])
        }
      >
        {kpis.length === 0 ? (
          <Text style={styles.emptyItalic}>No KPI cards yet.</Text>
        ) : (
          kpis.map((kpi, index) => (
            <View key={index} style={styles.rowCard}>
              <View style={{ marginBottom: 8 }}>
                <EditorLabel label="Card Label" />
                <TextInput
                  value={kpi.label}
                  onChangeText={(value) => patchRow(setKpis, index, { label: value })}
                  placeholder="e.g. Total Investment"
                  placeholderTextColor="#94a3b8"
                  style={styles.input}
                />
              </View>
              <View style={{ marginBottom: 8 }}>
                <EditorLabel label="Field Key" />
                <TextInput
                  value={kpi.key}
                  onChangeText={(value) => patchRow(setKpis, index, { key: value })}
                  placeholder="e.g. investment"
                  placeholderTextColor="#94a3b8"
                  autoCapitalize="none"
                  style={styles.input}
                />
              </View>
              <View style={{ marginBottom: 8 }}>
                <EditorLabel label="Aggregate" />
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <WebSelectField
                      value={kpi.aggregate}
                      options={AGGREGATES}
                      onChange={(value) => patchRow(setKpis, index, { aggregate: value })}
                      searchable={false}
                      compact
                      containerStyle={{ marginBottom: 0 }}
                    />
                  </View>
                  <IconButton
                    icon="delete"
                    color="#94a3b8"
                    onPress={() =>
                      requestRemove(() => setKpis((prev) => prev.filter((_, idx) => idx !== index)))
                    }
                    accessibilityLabel="Remove KPI"
                  />
                </View>
              </View>
              <View style={{ marginBottom: 8 }}>
                <EditorLabel label="Format" />
                <WebSelectField
                  value={kpi.format || ""}
                  options={FORMATS}
                  onChange={(value) => patchRow(setKpis, index, { format: value })}
                  searchable={false}
                  compact
                  containerStyle={{ marginBottom: 0 }}
                />
              </View>
              <View style={{ marginBottom: 8 }}>
                <EditorLabel label="Unit" />
                <TextInput
                  value={kpi.unit || ""}
                  onChangeText={(value) => patchRow(setKpis, index, { unit: value })}
                  placeholder="optional"
                  placeholderTextColor="#94a3b8"
                  style={styles.input}
                />
              </View>
              <View>
                <EditorLabel label="Icon" />
                <TextInput
                  value={kpi.icon || ""}
                  onChangeText={(value) => patchRow(setKpis, index, { icon: value })}
                  placeholder="e.g. savings"
                  placeholderTextColor="#94a3b8"
                  style={styles.input}
                />
              </View>
            </View>
          ))
        )}
      </EditorSection>

      <ConfirmDialog
        visible={Boolean(pendingRemove)}
        title="Remove Item"
        message="Remove this configuration row?"
        confirmText="Remove"
        onClose={() => setPendingRemove(null)}
        onConfirm={() => {
          const action = pendingRemove;
          setPendingRemove(null);
          action?.();
        }}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  overlayRoot: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  modalCard: {
    width: "100%",
    maxWidth: 672,
    backgroundColor: "#ffffff",
    borderRadius: 12,
    overflow: "hidden",
    shadowColor: "#000000",
    shadowOpacity: 0.25,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 20,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(188,202,196,0.2)",
    backgroundColor: "#ffffff",
  },
  modalTitle: { fontSize: 20, fontWeight: "700", color: UI.text, lineHeight: 26 },
  modalSubtitle: { fontSize: 14, color: "#3d4945", marginTop: 2, lineHeight: 20 },
  headerClose: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  toastHost: { paddingHorizontal: 24, paddingTop: 12 },
  modalScroll: { flexShrink: 1 },
  modalBody: { paddingHorizontal: 24, paddingVertical: 24 },
  modalFooterWrap: {
    borderTopWidth: 1,
    borderTopColor: "rgba(188,202,196,0.2)",
    backgroundColor: "#ffffff",
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  typeRowCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.25)",
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#ffffff",
  },
  typeName: { fontSize: 14, fontWeight: "600", color: UI.text },
  typeKey: { fontSize: 11, color: "#94a3b8", fontFamily: "monospace", marginTop: 1 },
  typeDesc: { fontSize: 12, color: "#3d4945", marginTop: 2 },
  footnote: {
    fontSize: 12,
    color: "#3d4945",
    lineHeight: 17,
    borderTopWidth: 1,
    borderTopColor: "rgba(188,202,196,0.12)",
    paddingTop: 14,
    marginTop: 16,
  },
  emptyItalic: { fontSize: 12, color: "#94a3b8", fontStyle: "italic" },
  emptyList: {
    fontSize: 13.5,
    color: "#3d4945",
    fontStyle: "italic",
    textAlign: "center",
    paddingVertical: 32,
  },
  editorBack: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 16, alignSelf: "flex-start" },
  formField: { marginBottom: 16 },
  topLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#3d4945",
    textTransform: "uppercase",
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  rowLabel: {
    fontSize: 10,
    fontWeight: "600",
    color: "#3d4945",
    textTransform: "uppercase",
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  input: {
    width: "100%",
    borderWidth: 1,
    borderColor: "#bccac4",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: UI.text,
    backgroundColor: "transparent",
  },
  editorSection: {
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.25)",
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
  },
  editorSectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  sectionTitle: { fontSize: 14, fontWeight: "700", color: UI.text },
  sectionHint: { fontSize: 11, color: "#3d4945", marginTop: 1, lineHeight: 15 },
  rowCard: {
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.25)",
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    backgroundColor: "#ffffff",
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#e6e9e9",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
});
