import { MaterialIcons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { WebModal } from "@/components/ui/WebModal";
import { WebSelectField, WebTextField } from "@/components/ui/FormFields";
import { UI } from "@/components/ui/kit";
import {
  buildDefaultAttrs,
  effectiveAssignmentType,
  programComponents,
  resolveTypeConfig,
} from "@/lib/livelihood";
import {
  livelihoodApi,
  type Assignment,
  type BeneficiaryOption,
  type LivelihoodProgram,
  type LivelihoodType,
} from "@/lib/services/livelihood";
import { errorMessage } from "@/lib/format";
import { DynamicFields } from "./DynamicFields";
import { FieldLabel, FormError, ModalFooter, PillButton, Tag, type ToastTone } from "./ui";

export function EnrollParticipantModal({
  visible,
  program,
  types,
  onClose,
  onSaved,
  notify,
}: {
  visible: boolean;
  program: LivelihoodProgram | null;
  types: LivelihoodType[];
  onClose: () => void;
  onSaved: () => void;
  notify: (message: string, tone?: ToastTone) => void;
}) {
  const components = useMemo(() => programComponents(program), [program]);
  const [beneficiaries, setBeneficiaries] = useState<BeneficiaryOption[]>([]);
  const [loadingPeople, setLoadingPeople] = useState(false);
  const [selectedBenId, setSelectedBenId] = useState("");
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [attrs, setAttrs] = useState<Record<string, Record<string, unknown>>>({});
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !program) return;
    const keys = components.map((component) => component.typeKey);
    const defaults: Record<string, Record<string, unknown>> = {};
    keys.forEach((key) => {
      defaults[key] = buildDefaultAttrs(resolveTypeConfig(key, types));
    });
    setSelectedKeys(keys);
    setAttrs(defaults);
    setSelectedBenId("");
    setNotes("");
    setError(null);
    setLoadingPeople(true);
    livelihoodApi
      .listBeneficiaries()
      .then(setBeneficiaries)
      .catch((err) => setError(errorMessage(err, "Failed to load participants")))
      .finally(() => setLoadingPeople(false));
  }, [visible, program, components, types]);

  const toggleType = (typeKey: string) => {
    if (selectedKeys.includes(typeKey)) {
      setSelectedKeys((prev) => prev.filter((key) => key !== typeKey));
      return;
    }
    setSelectedKeys((prev) => [...prev, typeKey]);
    setAttrs((prev) => ({
      ...prev,
      [typeKey]: prev[typeKey] || buildDefaultAttrs(resolveTypeConfig(typeKey, types)),
    }));
  };

  const setField = (typeKey: string, name: string, value: string) => {
    setAttrs((prev) => ({ ...prev, [typeKey]: { ...(prev[typeKey] || {}), [name]: value } }));
  };

  const submit = async () => {
    if (!program || saving) return;
    setError(null);
    if (!selectedBenId || selectedKeys.length === 0) {
      setError("Select a participant and at least one activity");
      return;
    }
    setSaving(true);
    try {
      await livelihoodApi.enroll(program.id, {
        beneficiaryId: selectedBenId,
        components: selectedKeys.map((typeKey) => ({
          typeKey,
          attributes: attrs[typeKey] || {},
          notes: notes.trim() || null,
        })),
      });
      notify("Participant enrolled successfully", "success");
      onSaved();
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Failed to enroll participant"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <WebModal
      visible={visible}
      title={`Enroll Participant${program?.name ? ` — ${program.name}` : ""}`}
      icon="person-add"
      onClose={onClose}
      footer={
        <ModalFooter>
          <PillButton label="Cancel" variant="secondary" onPress={onClose} />
          <PillButton label="Enroll" onPress={() => void submit()} loading={saving} disabled={saving} />
        </ModalFooter>
      }
    >
      <FormError message={error} />
      {loadingPeople ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 }}>
          <ActivityIndicator size="small" color={UI.primary} />
          <Text style={{ color: UI.muted, fontSize: 12 }}>Loading participants...</Text>
        </View>
      ) : null}
      <WebSelectField
        label="Participant"
        required
        value={selectedBenId}
        options={beneficiaries.map((beneficiary) => ({
          value: beneficiary.id,
          label: `${beneficiary.name || "Unnamed"} (${beneficiary.enrolmentId || beneficiary.id})`,
        }))}
        onChange={setSelectedBenId}
        placeholder="Select participant..."
        searchPlaceholder="Search by name or enrolment ID..."
        emptyText="No participants found"
        compact
      />

      <FieldLabel label="Activities" required />
      <View style={{ marginBottom: 12 }}>
        {components.map((component) => {
          const config = resolveTypeConfig(component.typeKey, types);
          const checked = selectedKeys.includes(component.typeKey);
          return (
            <TouchableOpacity
              key={component.typeKey}
              activeOpacity={0.8}
              style={[styles.checkRow, checked && styles.checkRowActive]}
              onPress={() => toggleType(component.typeKey)}
            >
              <MaterialIcons
                name={checked ? "check-box" : "check-box-outline-blank"}
                size={21}
                color={checked ? UI.primary : "#94a3b8"}
              />
              <Text style={{ fontSize: 14, fontWeight: "700", color: UI.text }}>
                {config?.label || component.typeKey}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {selectedKeys.map((typeKey) => {
        const config = resolveTypeConfig(typeKey, types);
        return (
          <View key={typeKey} style={styles.attrCard}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 }}>
              <MaterialIcons name={(config?.icon || "category") as never} size={17} color={UI.primary} />
              <Text style={styles.attrTitle}>{config?.label || typeKey}</Text>
            </View>
            <DynamicFields
              fields={config?.fields || []}
              values={attrs[typeKey] || {}}
              onChange={(name, value) => setField(typeKey, name, value)}
            />
          </View>
        );
      })}

      <WebTextField
        label="Notes"
        value={notes}
        onChangeText={setNotes}
        placeholder="Optional notes..."
        multiline
        compact
      />
    </WebModal>
  );
}

export function EditAssignmentModal({
  visible,
  program,
  assignment,
  types,
  onClose,
  onSaved,
  notify,
}: {
  visible: boolean;
  program: LivelihoodProgram | null;
  assignment: Assignment | null;
  types: LivelihoodType[];
  onClose: () => void;
  onSaved: () => void;
  notify: (message: string, tone?: ToastTone) => void;
}) {
  const typeKey = assignment && program ? effectiveAssignmentType(assignment, program) : "";
  const config = resolveTypeConfig(typeKey, types);
  const [attrs, setAttrs] = useState<Record<string, unknown>>({});
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !assignment) return;
    setAttrs({ ...(assignment.attributes || {}) });
    setNotes(assignment.notes || "");
    setError(null);
  }, [visible, assignment]);

  const submit = async () => {
    if (!program || !assignment || saving) return;
    setSaving(true);
    setError(null);
    try {
      await livelihoodApi.updateAssignment(program.id, assignment.id, {
        attributes: attrs,
        notes: notes.trim() || null,
      });
      notify("Assignment updated", "success");
      onSaved();
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Failed to update assignment"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <WebModal
      visible={visible}
      title="Edit Assignment"
      subtitle={config?.label || typeKey}
      icon="edit"
      onClose={onClose}
      footer={
        <ModalFooter>
          <PillButton label="Cancel" variant="secondary" onPress={onClose} />
          <PillButton
            label="Save Changes"
            onPress={() => void submit()}
            loading={saving}
            disabled={saving}
          />
        </ModalFooter>
      }
    >
      <FormError message={error} />
      <DynamicFields
        fields={config?.fields || []}
        values={attrs}
        onChange={(name, value) => setAttrs((prev) => ({ ...prev, [name]: value }))}
      />
      <WebTextField
        label="Notes"
        value={notes}
        onChangeText={setNotes}
        placeholder="Optional notes..."
        multiline
        compact
      />
      {config?.label ? <Tag label={config.label} bg="#e6f2ef" color={UI.primary} tiny /> : null}
    </WebModal>
  );
}

const styles = StyleSheet.create({
  checkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingHorizontal: 11,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 6,
  },
  checkRowActive: { borderColor: "rgba(0,104,87,0.35)", backgroundColor: "rgba(0,104,87,0.05)" },
  attrCard: {
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    backgroundColor: "#fbfdfc",
  },
  attrTitle: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.5,
    color: "#475569",
    textTransform: "uppercase",
  },
});
