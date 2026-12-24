import { Button, ErrorNotice, UI } from "@/components/ui/kit";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { WebSelectField, WebTextField } from "@/components/ui/FormFields";
import { WebModal } from "@/components/ui/WebModal";
import { useToast } from "@/context/ToastContext";
import { errorMessage } from "@/lib/format";
import { PERIOD_LOCKED_KEYS } from "@/lib/leavePermissions";
import { QUOTA_PERIOD_OPTIONS, QUOTA_PERIODS } from "@/lib/leavePolicy";
import {
  leavesApi,
  type LeaveConfigInput,
} from "@/lib/services/leaves";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

type PolicyDraft = Record<string, any>;

const NUMERIC_FIELDS: [string, string][] = [
  ["annualQuota", "Entitlement (days / year)"],
  ["quarterlyQuota", "Quarterly quota (days)"],
  ["maxConsecutiveDays", "Max consecutive days"],
  ["maxConsecutiveMonths", "Max consecutive months"],
  ["minServiceDays", "Min service days"],
  ["medicalCertificateAfterDays", "Certificate after (days)"],
  ["validityDays", "Validity days"],
];

function emptyPolicyType(): PolicyDraft {
  return {
    key: "",
    name: "",
    code: "",
    quotaPeriod: QUOTA_PERIODS.CALENDAR_YEAR,
    annualQuota: "",
    quarterlyQuota: "",
    maxConsecutiveDays: "",
    maxConsecutiveMonths: "",
    minServiceDays: "",
    medicalCertificateAfterDays: "",
    validityDays: "",
    softMaxConsecutive: false,
    paid: true,
    holidayNameRequired: false,
    policyNote: "",
    active: true,
  };
}

function toNullableNumber(value: unknown): number | null {
  if (value === "" || value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function toQuotaNumber(value: unknown): number {
  const number = toNullableNumber(value);
  return number == null ? 0 : number;
}

function configPayload(config: PolicyDraft): LeaveConfigInput {
  return {
    key: config.key || undefined,
    name: config.name,
    code: config.code || "",
    policyNote: config.policyNote || "",
    annualQuota: toQuotaNumber(config.annualQuota),
    quarterlyQuota: toNullableNumber(config.quarterlyQuota),
    quotaPeriod: config.quotaPeriod,
    maxConsecutiveDays: toNullableNumber(config.maxConsecutiveDays),
    maxConsecutiveMonths: toNullableNumber(config.maxConsecutiveMonths),
    softMaxConsecutive: Boolean(config.softMaxConsecutive),
    minServiceDays: toNullableNumber(config.minServiceDays),
    medicalCertificateAfterDays: toNullableNumber(config.medicalCertificateAfterDays),
    validityDays: toNullableNumber(config.validityDays),
    paid: config.paid !== false,
    holidayNameRequired: Boolean(config.holidayNameRequired),
    active: config.active !== false,
  };
}

function hasPolicyErrors(configs: PolicyDraft[]): boolean {
  return configs.some((config) => {
    if (!String(config.name || "").trim()) return true;
    const nonNegativeFields = [
      config.annualQuota,
      config.quarterlyQuota,
      config.minServiceDays,
      config.medicalCertificateAfterDays,
    ];
    if (
      nonNegativeFields.some((value) => {
        if (value === "" || value === null || value === undefined) return false;
        const number = Number(value);
        return !Number.isFinite(number) || number < 0;
      })
    ) {
      return true;
    }
    const positiveFields = [
      config.maxConsecutiveDays,
      config.maxConsecutiveMonths,
      config.validityDays,
    ];
    if (
      positiveFields.some((value) => {
        if (value === "" || value === null || value === undefined) return false;
        const number = Number(value);
        return !Number.isFinite(number) || number < 1;
      })
    ) {
      return true;
    }
    return (
      config.maxConsecutiveMonths !== "" &&
      config.maxConsecutiveMonths !== null &&
      config.maxConsecutiveMonths !== undefined &&
      Number(config.maxConsecutiveMonths) > 12
    );
  });
}

export function LeavePolicyModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const toast = useToast();
  const [configs, setConfigs] = useState<PolicyDraft[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [policyError, setPolicyError] = useState("");
  const [showAddType, setShowAddType] = useState(false);
  const [newPolicyType, setNewPolicyType] = useState<PolicyDraft>(emptyPolicyType());
  const [creatingType, setCreatingType] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PolicyDraft | null>(null);

  const fetchPolicy = useCallback(async () => {
    setLoading(true);
    setPolicyError("");
    try {
      const response = await leavesApi.configs();
      setConfigs((response.data || []) as PolicyDraft[]);
    } catch (err) {
      setPolicyError(errorMessage(err, "Failed to load leave policy"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible) {
      setShowAddType(false);
      setNewPolicyType(emptyPolicyType());
      setPolicyError("");
      setDeleteTarget(null);
      void fetchPolicy();
    }
  }, [visible, fetchPolicy]);

  const updateConfig = (index: number, patch: Record<string, any>) => {
    setConfigs((prev) =>
      prev.map((config, configIndex) => (configIndex === index ? { ...config, ...patch } : config)),
    );
    setPolicyError("");
  };

  const policyHasErrors = hasPolicyErrors(configs);

  const savePolicy = async () => {
    if (policyHasErrors) {
      toast.error("Please correct the highlighted policy values.");
      return;
    }
    setSavingPolicy(true);
    setPolicyError("");
    try {
      const response = await leavesApi.saveConfigs(configs.map(configPayload));
      setConfigs((response.data || []) as PolicyDraft[]);
      toast.success("Leave policy updated");
      onClose();
    } catch (err) {
      const message = errorMessage(err, "Failed to save policy");
      setPolicyError(message);
      toast.error(message);
    } finally {
      setSavingPolicy(false);
    }
  };

  const createLeaveType = async () => {
    if (!String(newPolicyType.name || "").trim()) {
      setPolicyError("Leave type name is required.");
      return;
    }
    setCreatingType(true);
    setPolicyError("");
    try {
      await leavesApi.createConfig(configPayload(newPolicyType));
      const response = await leavesApi.configs();
      setConfigs((response.data || []) as PolicyDraft[]);
      setNewPolicyType(emptyPolicyType());
      setShowAddType(false);
      toast.success("Leave type added");
    } catch (err) {
      const message = errorMessage(err, "Failed to create leave type");
      setPolicyError(message);
      toast.error(message);
    } finally {
      setCreatingType(false);
    }
  };

  const deleteLeaveType = async (config: PolicyDraft) => {
    if (config.isSystem) return;
    try {
      await leavesApi.deleteConfig(config.key);
      setConfigs((prev) => prev.filter((item) => item.key !== config.key));
      setPolicyError("");
      toast.success("Leave type deleted");
    } catch (err) {
      const message = errorMessage(err, "Failed to delete leave type");
      setPolicyError(message);
      toast.error(message);
    }
  };

  const renderNumberInput = (
    config: PolicyDraft,
    setValue: (field: string, value: string) => void,
    field: string,
    label: string,
  ) => (
    <WebTextField
      key={field}
      label={label}
      value={config[field] === null || config[field] === undefined ? "" : String(config[field])}
      onChangeText={(value) => setValue(field, value)}
      keyboardType={
        field === "annualQuota" || field === "quarterlyQuota" ? "decimal-pad" : "numeric"
      }
      placeholder={field === "quarterlyQuota" ? "Optional per-quarter cap" : undefined}
    />
  );

  const renderCheckbox = (
    checked: boolean,
    onChange: (checked: boolean) => void,
    label: string,
  ) => (
    <TouchableOpacity
      key={label}
      activeOpacity={0.75}
      onPress={() => onChange(!checked)}
      style={styles.checkboxRow}
    >
      <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
        {checked ? <MaterialIcons name="check" size={14} color="#fff" /> : null}
      </View>
      <Text style={styles.checkboxLabel}>{label}</Text>
    </TouchableOpacity>
  );

  const footer = (
    <View style={styles.footer}>
      <Button title="Cancel" variant="secondary" compact onPress={onClose} style={{ flex: 1 }} />
      <Button
        title={savingPolicy ? "Saving..." : "Save Policy"}
        compact
        loading={savingPolicy}
        disabled={savingPolicy || policyHasErrors || loading || configs.length === 0}
        onPress={() => void savePolicy()}
        style={{ flex: 1 }}
      />
    </View>
  );

  return (
    <>
      <WebModal
        visible={visible}
        title="Leave Policy"
        subtitle="Configure entitlements and limits. Built-in types keep their core behaviour; custom types can be added for future needs."
        icon="policy"
        onClose={onClose}
        footer={footer}
      >
        <View style={{ gap: 14 }}>
          <View style={styles.topRow}>
            <Text style={styles.countLabel}>{configs.length} leave type(s)</Text>
            <Button
              title={showAddType ? "Close Add Form" : "+ Add Leave Type"}
              compact
              variant="secondary"
              onPress={() => {
                setShowAddType((prev) => !prev);
                setPolicyError("");
              }}
            />
          </View>

          {policyError ? <ErrorNotice message={policyError} /> : null}
          {loading ? <Text style={styles.loadingText}>Loading leave policy…</Text> : null}

          {showAddType ? (
            <View style={styles.addCard}>
              <Text style={styles.addTitle}>New Leave Type</Text>
              <WebTextField
                label="Name"
                required
                value={newPolicyType.name}
                onChangeText={(value) => setNewPolicyType((prev) => ({ ...prev, name: value }))}
                placeholder="e.g. Study Leave"
              />
              <WebTextField
                label="Short code"
                value={newPolicyType.code || ""}
                onChangeText={(value) => setNewPolicyType((prev) => ({ ...prev, code: value }))}
                placeholder="e.g. STL"
                autoCapitalize="characters"
              />
              <WebSelectField
                label="Period"
                value={newPolicyType.quotaPeriod}
                options={QUOTA_PERIOD_OPTIONS}
                onChange={(value) => setNewPolicyType((prev) => ({ ...prev, quotaPeriod: value }))}
                searchable={false}
              />
              {renderNumberInput(newPolicyType, (field, value) => setNewPolicyType((prev) => ({ ...prev, [field]: value })), "annualQuota", "Entitlement (days / year)")}
              {newPolicyType.quotaPeriod === QUOTA_PERIODS.CALENDAR_YEAR
                ? renderNumberInput(newPolicyType, (field, value) => setNewPolicyType((prev) => ({ ...prev, [field]: value })), "quarterlyQuota", "Quarterly quota (days)")
                : null}
              {renderNumberInput(newPolicyType, (field, value) => setNewPolicyType((prev) => ({ ...prev, [field]: value })), "maxConsecutiveDays", "Max consecutive days")}
              {renderNumberInput(newPolicyType, (field, value) => setNewPolicyType((prev) => ({ ...prev, [field]: value })), "minServiceDays", "Min service days")}
              {renderNumberInput(newPolicyType, (field, value) => setNewPolicyType((prev) => ({ ...prev, [field]: value })), "medicalCertificateAfterDays", "Certificate after (days)")}
              <WebTextField
                label="Policy note"
                value={newPolicyType.policyNote || ""}
                onChangeText={(value) => setNewPolicyType((prev) => ({ ...prev, policyNote: value }))}
                placeholder="Shown to employees when applying"
                multiline
              />
              <View style={styles.checkboxGroup}>
                {renderCheckbox(Boolean(newPolicyType.paid), (checked) => setNewPolicyType((prev) => ({ ...prev, paid: checked })), "Paid leave")}
                {renderCheckbox(Boolean(newPolicyType.softMaxConsecutive), (checked) => setNewPolicyType((prev) => ({ ...prev, softMaxConsecutive: checked })), "Consecutive limit is a warning")}
              </View>
              <Button
                title={creatingType ? "Adding..." : "Add Leave Type"}
                compact
                loading={creatingType}
                onPress={() => void createLeaveType()}
              />
            </View>
          ) : null}

          {configs.map((config, index) => {
            const isCredit = config.quotaPeriod === QUOTA_PERIODS.CREDIT;
            const periodLocked = PERIOD_LOCKED_KEYS.includes(config.key);
            return (
              <View key={config.key} style={styles.configCard}>
                <View style={styles.configHeader}>
                  <View style={{ flex: 1, minWidth: 130 }}>
                    <WebTextField
                      label="Name"
                      required
                      compact
                      value={config.name || ""}
                      onChangeText={(value) => updateConfig(index, { name: value })}
                    />
                  </View>
                  <View style={{ width: 88 }}>
                    <WebTextField
                      label="Code"
                      compact
                      value={config.code || ""}
                      onChangeText={(value) => updateConfig(index, { code: value })}
                      autoCapitalize="characters"
                      placeholder="Code"
                    />
                  </View>
                </View>

                <View style={styles.configMetaRow}>
                  <View style={styles.kindPill}>
                    <Text style={styles.kindPillText}>{config.isSystem ? "Built-in" : "Custom"}</Text>
                  </View>
                  {renderCheckbox(Boolean(config.active), (checked) => updateConfig(index, { active: checked }), "Active")}
                  {!config.isSystem ? (
                    <TouchableOpacity onPress={() => setDeleteTarget(config)} hitSlop={8}>
                      <Text style={styles.deleteText}>Delete</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                {isCredit ? (
                  <WebTextField label="Period" value="Compensatory credit" editable={false} />
                ) : (
                  <WebSelectField
                    label="Period"
                    value={config.quotaPeriod || QUOTA_PERIODS.CALENDAR_YEAR}
                    options={QUOTA_PERIOD_OPTIONS}
                    onChange={(value) => updateConfig(index, { quotaPeriod: value })}
                    disabled={periodLocked}
                    searchable={false}
                  />
                )}

                {NUMERIC_FIELDS.map(([field, label]) => {
                  if (field === "quarterlyQuota" && config.quotaPeriod !== QUOTA_PERIODS.CALENDAR_YEAR) {
                    return null;
                  }
                  return renderNumberInput(
                    config,
                    (fieldName, value) => updateConfig(index, { [fieldName]: value }),
                    field,
                    label,
                  );
                })}

                <View style={styles.checkboxGroup}>
                  {renderCheckbox(Boolean(config.paid), (checked) => updateConfig(index, { paid: checked }), "Paid leave")}
                  {renderCheckbox(Boolean(config.softMaxConsecutive), (checked) => updateConfig(index, { softMaxConsecutive: checked }), "Consecutive limit is a warning")}
                  {renderCheckbox(Boolean(config.holidayNameRequired), (checked) => updateConfig(index, { holidayNameRequired: checked }), "Holiday name required")}
                </View>

                <WebTextField
                  label="Policy note"
                  value={config.policyNote || ""}
                  onChangeText={(value) => updateConfig(index, { policyNote: value })}
                  multiline
                />
              </View>
            );
          })}

          {policyHasErrors ? (
            <Text style={styles.validationText}>
              Check leave type names and numeric policy values before saving.
            </Text>
          ) : null}
        </View>
      </WebModal>

      <ConfirmDialog
        visible={Boolean(deleteTarget)}
        title="Delete Leave Type"
        message={
          deleteTarget
            ? `Delete "${deleteTarget.name}"? Types with existing requests can only be deactivated.`
            : "Delete this leave type?"
        }
        confirmText="Delete"
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void deleteLeaveType(deleteTarget);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: "row", gap: 10 },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" },
  countLabel: { fontSize: 10.5, fontWeight: "800", color: UI.muted, textTransform: "uppercase", letterSpacing: 0.8 },
  loadingText: { textAlign: "center", fontSize: 13, color: UI.muted, paddingVertical: 18 },
  addCard: { borderWidth: 1, borderColor: "rgba(0,104,87,0.2)", backgroundColor: "rgba(0,104,87,0.04)", borderRadius: 14, padding: 12 },
  addTitle: { fontSize: 14, fontWeight: "800", color: UI.text, marginBottom: 12 },
  configCard: { borderWidth: 1, borderColor: "rgba(188,202,196,0.3)", borderRadius: 14, padding: 12 },
  configHeader: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  configMetaRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10, marginBottom: 12 },
  kindPill: { backgroundColor: "#f1f5f9", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  kindPillText: { fontSize: 9, fontWeight: "800", color: UI.muted, textTransform: "uppercase" },
  deleteText: { fontSize: 11, fontWeight: "800", color: UI.danger, padding: 4 },
  checkboxGroup: { flexDirection: "row", flexWrap: "wrap", gap: 14, marginBottom: 14 },
  checkboxRow: { flexDirection: "row", alignItems: "center", gap: 7, paddingVertical: 4 },
  checkbox: { width: 18, height: 18, borderRadius: 4, borderWidth: 1.5, borderColor: "#94a3b8", alignItems: "center", justifyContent: "center", backgroundColor: "#fff" },
  checkboxChecked: { backgroundColor: UI.primary, borderColor: UI.primary },
  checkboxLabel: { fontSize: 11, fontWeight: "800", color: UI.muted, textTransform: "uppercase", flexShrink: 1 },
  validationText: { fontSize: 11.5, fontWeight: "600", color: UI.danger },
});
