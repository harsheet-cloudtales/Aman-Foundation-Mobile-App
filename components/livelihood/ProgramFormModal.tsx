import { MaterialIcons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { WebModal } from "@/components/ui/WebModal";
import { WebTextField } from "@/components/ui/FormFields";
import { useLivelihoodTypes } from "@/hooks/useLivelihoodTypes";
import {
  PROGRAM_DESC_MAX_CHARS,
  PROGRAM_DESC_MAX_WORDS,
  PROGRAM_NAME_MAX_CHARS,
  PROGRAM_NAME_MAX_WORDS,
  countProgramWords,
  programComponents,
  validateProgramText,
} from "@/lib/livelihood";
import {
  livelihoodApi,
  type LivelihoodCategory,
  type LivelihoodProgram,
  type LivelihoodType,
} from "@/lib/services/livelihood";
import { errorMessage } from "@/lib/format";
import { UI } from "@/components/ui/kit";
import { FieldLabel, FormError, ModalFooter, PillButton, Tag, type ToastTone } from "./ui";

interface FormComponent {
  typeKey: string;
  target: string;
}

export function ProgramFormModal({
  visible,
  mode,
  category,
  program,
  onClose,
  onSaved,
  notify,
}: {
  visible: boolean;
  mode: "add" | "edit";
  category?: LivelihoodCategory;
  program?: LivelihoodProgram | null;
  onClose: () => void;
  onSaved: () => void;
  notify: (message: string, tone?: ToastTone) => void;
}) {
  const { types, loading: typesLoading } = useLivelihoodTypes();
  const isEdit = mode === "edit";
  const effectiveCategory = isEdit ? program?.category || "FARM" : category || "FARM";

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [totalTarget, setTotalTarget] = useState("");
  const [components, setComponents] = useState<FormComponent[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    if (isEdit && program) {
      setName(program.name || "");
      setDescription(program.description || "");
      setTotalTarget(program.totalTarget != null ? String(program.totalTarget) : "");
      setComponents(
        programComponents(program).map((component) => ({
          typeKey: component.typeKey,
          target: component.target != null ? String(component.target) : "",
        })),
      );
    } else {
      setName("");
      setDescription("");
      setTotalTarget("");
      setComponents([]);
    }
  }, [visible, isEdit, program]);

  // A Farm program may only use Farm types, a Non-Farm program only Non-Farm
  // types. Only Integrated (MIXED) programs can combine both categories.
  const showFarm = effectiveCategory === "FARM" || effectiveCategory === "MIXED";
  const showNonFarm = effectiveCategory === "NON_FARM" || effectiveCategory === "MIXED";
  const farmTypes = useMemo(
    () => (showFarm ? types.filter((type) => type.category === "FARM" && (isEdit || type.active)) : []),
    [types, isEdit, showFarm],
  );
  const nonFarmTypes = useMemo(
    () => (showNonFarm ? types.filter((type) => type.category === "NON_FARM" && (isEdit || type.active)) : []),
    [types, isEdit, showNonFarm],
  );

  const assignmentCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    (program?.assignments || []).forEach((assignment) => {
      const key = assignment.typeKey || program?.type || "";
      if (key) counts[key] = (counts[key] || 0) + 1;
    });
    return counts;
  }, [program]);

  const nameWords = countProgramWords(name);
  const descWords = countProgramWords(description);
  const nameOver = nameWords > PROGRAM_NAME_MAX_WORDS || name.length > PROGRAM_NAME_MAX_CHARS;
  const descOver =
    descWords > PROGRAM_DESC_MAX_WORDS || description.length > PROGRAM_DESC_MAX_CHARS;

  const isSelected = (key: string) => components.some((component) => component.typeKey === key);

  const toggleType = (type: LivelihoodType) => {
    setError(null);
    if (isSelected(type.key)) {
      if (components.length === 1) {
        setError("A program must keep at least one type");
        return;
      }
      const count = assignmentCounts[type.key] || 0;
      if (isEdit && count > 0) {
        setError(
          `${type.label} has ${count} enrolled participant${count === 1 ? "" : "s"}. Remove those assignments first.`,
        );
        return;
      }
      setComponents((prev) => prev.filter((component) => component.typeKey !== type.key));
      return;
    }
    setComponents((prev) => [...prev, { typeKey: type.key, target: "" }]);
  };

  const setTarget = (key: string, value: string) => {
    setComponents((prev) =>
      prev.map((component) => (component.typeKey === key ? { ...component, target: value } : component)),
    );
  };

  const submit = async () => {
    if (saving) return;
    setError(null);
    const textError = validateProgramText(name, description);
    if (textError) {
      setError(textError);
      return;
    }
    if (components.length === 0) {
      setError("Select at least one program type");
      return;
    }
    if (!isEdit && effectiveCategory === "MIXED") {
      const hasFarm = components.some((component) => farmTypes.some((type) => type.key === component.typeKey));
      const hasNonFarm = components.some((component) =>
        nonFarmTypes.some((type) => type.key === component.typeKey),
      );
      if (!hasFarm || !hasNonFarm) {
        setError("An integrated program must include at least one Farm and one Non-Farm type");
        return;
      }
    }

    setSaving(true);
    try {
      if (isEdit && program) {
        await livelihoodApi.updateProgram(program.id, {
          name: name.trim(),
          description: description.trim() || null,
          totalTarget: totalTarget === "" ? null : totalTarget,
          components: components.map((component) => ({
            typeKey: component.typeKey,
            target: component.target === "" ? null : component.target,
          })),
        });
        notify("Program updated", "success");
      } else {
        await livelihoodApi.createProgram({
          name: name.trim(),
          description: description.trim() || null,
          components: components.map((component) => ({
            typeKey: component.typeKey,
            target: component.target === "" ? null : component.target,
          })),
        });
        notify("Program created", "success");
      }
      onSaved();
      onClose();
    } catch (err) {
      const message = errorMessage(err, isEdit ? "Failed to update program" : "Failed to create program");
      setError(message);
      notify(message, "error");
    } finally {
      setSaving(false);
    }
  };

  const heading =
    mode === "edit"
      ? "Edit Program"
      : effectiveCategory === "MIXED"
        ? "Add Integrated Program"
        : `Add ${effectiveCategory === "FARM" ? "Farm" : "Non-Farm"} Program`;
  const subtitle =
    mode === "edit"
      ? effectiveCategory === "MIXED"
        ? "Integrated program"
        : effectiveCategory === "FARM"
          ? "Farm program"
          : "Non-Farm program"
      : "Select one or more activity types for this program.";

  const renderType = (type: LivelihoodType) => {
    const selected = isSelected(type.key);
    const count = assignmentCounts[type.key] || 0;
    const target = components.find((component) => component.typeKey === type.key)?.target ?? "";
    return (
      <View key={type.key} style={[styles.typeBox, selected && styles.typeBoxSelected]}>
        <TouchableOpacity activeOpacity={0.8} onPress={() => toggleType(type)} style={styles.typeRow}>
          <MaterialIcons
            name={selected ? "check-box" : "check-box-outline-blank"}
            size={21}
            color={selected ? UI.primary : "#94a3b8"}
          />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.typeTitleRow}>
              <MaterialIcons name={(type.icon || "category") as never} size={16} color={UI.primary} />
              <Text style={styles.typeLabel}>{type.label}</Text>
              {!type.active ? <Tag label="Inactive" bg="#e2e8f0" color="#475569" tiny /> : null}
              {count > 0 ? <Tag label={`${count} enrolled`} bg="#e6f2ef" color={UI.primary} tiny /> : null}
            </View>
            {type.description ? <Text style={styles.typeDescription}>{type.description}</Text> : null}
          </View>
        </TouchableOpacity>
        {selected ? (
          <View style={styles.targetRow}>
            <Text style={styles.targetLabel}>Target</Text>
            <TextInput
              value={target}
              onChangeText={(value) => setTarget(type.key, value)}
              placeholder={`e.g. 25 ${type.programTargetUnit || "units"}`}
              placeholderTextColor="#94a3b8"
              keyboardType="decimal-pad"
              style={styles.targetInput}
            />
            <Text style={styles.targetUnit}>{type.programTargetUnit || "units"}</Text>
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <WebModal
      visible={visible}
      title={heading}
      subtitle={subtitle}
      icon={mode === "edit" ? "edit" : "add-box"}
      onClose={onClose}
      footer={
        <ModalFooter>
          <PillButton label={mode === "edit" ? "Close" : "Cancel"} variant="secondary" onPress={onClose} />
          <PillButton
            label={saving ? (mode === "edit" ? "Saving..." : "Creating...") : mode === "edit" ? "Save Changes" : "Create Program"}
            onPress={() => void submit()}
            disabled={saving || nameOver || descOver}
            loading={saving}
          />
        </ModalFooter>
      }
    >
      <FormError message={error} />
      <View style={styles.counterRow}>
        <FieldLabel label="Program Name" required />
        <Text style={[styles.counter, nameOver && styles.counterOver]}>
          {nameWords}/{PROGRAM_NAME_MAX_WORDS} words
        </Text>
      </View>
      <WebTextField
        value={name}
        onChangeText={setName}
        placeholder="e.g. Kalgachia Integrated Livelihood 2026"
        maxLength={PROGRAM_NAME_MAX_CHARS}
        compact
      />
      <View style={styles.limitRow}>
        <Text style={[styles.limitHint, nameOver && styles.counterOver]}>
          {nameOver
            ? `Shorten the name to ${PROGRAM_NAME_MAX_WORDS} words or fewer.`
            : `Up to ${PROGRAM_NAME_MAX_WORDS} words.`}
        </Text>
        <Text style={[styles.counter, nameOver && styles.counterOver]}>
          {name.length}/{PROGRAM_NAME_MAX_CHARS} chars
        </Text>
      </View>

      <View style={styles.counterRow}>
        <FieldLabel label="Description" />
        <Text style={[styles.counter, descOver && styles.counterOver]}>
          {descWords}/{PROGRAM_DESC_MAX_WORDS} words
        </Text>
      </View>
      <WebTextField
        value={description}
        onChangeText={setDescription}
        placeholder="Describe program details..."
        multiline
        maxLength={PROGRAM_DESC_MAX_CHARS}
        compact
      />
      <View style={styles.limitRow}>
        <Text style={[styles.limitHint, descOver && styles.counterOver]}>
          {descOver
            ? `Shorten the description to ${PROGRAM_DESC_MAX_WORDS} words or fewer.`
            : `Up to ${PROGRAM_DESC_MAX_WORDS} words.`}
        </Text>
        <Text style={[styles.counter, descOver && styles.counterOver]}>
          {description.length}/{PROGRAM_DESC_MAX_CHARS} chars
        </Text>
      </View>

      <FieldLabel label="Program Types" />
      {isEdit ? (
        <Text style={styles.helper}>A type with enrolled participants cannot be removed. Remove those assignments first.</Text>
      ) : null}
      {typesLoading && types.length === 0 ? <Text style={styles.helper}>Loading types...</Text> : null}
      {showFarm && farmTypes.length > 0 ? (
        <View style={{ marginBottom: 10 }}>
          <Text style={styles.groupTitle}>
            {!isEdit && effectiveCategory === "FARM" ? "Farm activities" : "Farm"}
          </Text>
          {farmTypes.map(renderType)}
        </View>
      ) : null}
      {showNonFarm && nonFarmTypes.length > 0 ? (
        <View style={{ marginBottom: 10 }}>
          <Text style={styles.groupTitle}>
            {!isEdit && effectiveCategory === "NON_FARM" ? "Non-Farm activities" : "Non-Farm"}
          </Text>
          {nonFarmTypes.map(renderType)}
        </View>
      ) : null}
      {!typesLoading && farmTypes.length === 0 && nonFarmTypes.length === 0 ? (
        <Text style={styles.helper}>No active types are configured. Add types from Manage Types first.</Text>
      ) : null}

      {isEdit ? (
        <>
          <FieldLabel label="Overall Target (optional)" />
          <TextInput
            value={totalTarget}
            onChangeText={setTotalTarget}
            placeholder="Optional"
            placeholderTextColor="#94a3b8"
            keyboardType="decimal-pad"
            style={styles.plainInput}
          />
        </>
      ) : null}
    </WebModal>
  );
}

const styles = StyleSheet.create({
  counterRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  counter: { fontSize: 11, fontWeight: "700", color: "#64748b", marginBottom: 6 },
  limitRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: -8,
    marginBottom: 14,
  },
  limitHint: { flex: 1, fontSize: 11, color: "#64748b", fontWeight: "500" },
  counterOver: { color: "#dc2626", fontWeight: "700" },
  helper: { fontSize: 11, color: "#64748b", marginBottom: 8, lineHeight: 16 },
  groupTitle: { fontSize: 11, fontWeight: "800", color: "#64748b", letterSpacing: 0.6, marginBottom: 6, marginTop: 4 },
  typeBox: {
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    marginBottom: 7,
  },
  typeBoxSelected: { borderColor: "rgba(0,104,87,0.35)", backgroundColor: "rgba(0,104,87,0.05)" },
  typeRow: { flexDirection: "row", alignItems: "flex-start", gap: 9 },
  typeTitleRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 5 },
  typeLabel: { fontSize: 14, fontWeight: "700", color: UI.text },
  typeDescription: { fontSize: 11, color: "#64748b", marginTop: 3, lineHeight: 15 },
  targetRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 8, paddingLeft: 30 },
  targetLabel: { fontSize: 11, color: "#64748b" },
  targetInput: {
    flex: 1,
    minWidth: 80,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
    fontSize: 13,
    color: UI.text,
    backgroundColor: "#fff",
  },
  targetUnit: { fontSize: 11, color: "#64748b" },
  plainInput: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: UI.text,
    backgroundColor: "#fff",
  },
});
