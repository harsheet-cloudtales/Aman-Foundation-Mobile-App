import { Button, ErrorNotice, UI } from "@/components/ui/kit";
import { WebDateField, WebSelectField, WebTextField } from "@/components/ui/FormFields";
import { formatDate } from "@/lib/format";
import {
  POLICY_FLAGS,
  QUOTA_PERIODS,
  daysInclusive,
  formatQuarterKey,
  getMaxEndDateForMonths,
  getPolicyWarnings,
  parseDateOnly,
  parseLegacyLeaveRange,
  splitDaysByQuarter,
} from "@/lib/leavePolicy";
import type {
  CompOffCredit,
  Leave,
  LeavePayload,
  LeaveSummary,
  LeaveTypeConfig,
} from "@/lib/services/leaves";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

const REASON_MAX_CHARS = 300;
const REASON_MAX_WORDS = 50;

function countWords(value: string) {
  return String(value || "").trim().split(/\s+/).filter(Boolean).length;
}

function toDateKey(value?: string | Date | null) {
  const parsed = parseDateOnly(value);
  return parsed ? parsed.toISOString().slice(0, 10) : "";
}

function emptyForm(config?: LeaveTypeConfig) {
  return {
    leaveTypeKey: config?.key || "",
    isMultiple: false,
    singleDate: "",
    fromDate: "",
    toDate: "",
    compOffWorkedDate: "",
    holidayName: "",
    reason: "",
  };
}

function leaveToForm(
  leave: Leave,
  configs: LeaveTypeConfig[],
  fallback?: LeaveTypeConfig,
) {
  const config =
    configs.find((item) => item.key === leave.leaveTypeKey) ||
    configs.find((item) => item.name === leave.type) ||
    fallback;
  const fallbackRange = parseLegacyLeaveRange(leave.dates);
  const start = parseDateOnly(leave.startDate) || fallbackRange.startDate;
  const end = parseDateOnly(leave.endDate) || fallbackRange.endDate || start;
  const isMultiple = Boolean(start && end && start.getTime() !== end.getTime());
  return {
    leaveTypeKey: config?.key || leave.leaveTypeKey || "",
    isMultiple,
    singleDate: !isMultiple && start ? toDateKey(start) : "",
    fromDate: isMultiple && start ? toDateKey(start) : "",
    toDate: isMultiple && end ? toDateKey(end) : "",
    compOffWorkedDate: leave.compOffWorkedDate ? toDateKey(leave.compOffWorkedDate) : "",
    holidayName: leave.holidayName || "",
    reason: leave.reason || "",
  };
}

interface Props {
  configs: LeaveTypeConfig[];
  initial?: Leave | null;
  summary?: LeaveSummary | null;
  holidayDateKeys?: string[];
  submitting: boolean;
  error?: string | null;
  onSubmit: (payload: LeavePayload) => void;
  onCancel?: () => void;
  submitLabel?: string;
}

export default function LeaveForm({
  configs,
  initial,
  summary,
  holidayDateKeys = [],
  submitting,
  error,
  onSubmit,
  onCancel,
  submitLabel = "Submit Request",
}: Props) {
  const active = useMemo(() => configs.filter((config) => config.active), [configs]);
  const defaultConfig = active[0];
  const [form, setForm] = useState(() =>
    initial ? leaveToForm(initial, active, defaultConfig) : emptyForm(defaultConfig),
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const selectedConfig = active.find((config) => config.key === form.leaveTypeKey) || null;
  const selectedType = selectedConfig ? summary?.types?.[selectedConfig.key] : null;
  const isCompOffSelected =
    selectedConfig?.systemType === "COMP_OFF" || selectedConfig?.key === "COMP_OFF";

  const startDate = parseDateOnly(form.isMultiple ? form.fromDate : form.singleDate);
  const endDate = parseDateOnly(form.isMultiple ? form.toDate : form.singleDate);
  const requestedDays =
    startDate && endDate && endDate >= startDate ? daysInclusive(startDate, endDate) : 0;
  const leaveStartKey = startDate ? startDate.toISOString().slice(0, 10) : "";
  const holidayKeySet = useMemo(() => new Set(holidayDateKeys), [holidayDateKeys]);

  const availableCompOffCredits = useMemo(
    () =>
      (summary?.compOff?.credits || []).filter((credit: CompOffCredit) => {
        const isCurrentReservation =
          initial?.compOffCreditId &&
          credit.id === initial.compOffCreditId &&
          credit.status === "Reserved";
        if (credit.status !== "Available" && !isCurrentReservation) return false;
        const workedKey = toDateKey(credit.workedDate);
        if (!workedKey) return false;
        if (leaveStartKey && workedKey >= leaveStartKey) return false;
        const workedDate = parseDateOnly(credit.workedDate);
        return Boolean(
          workedDate && (workedDate.getUTCDay() === 0 || holidayKeySet.has(workedKey)),
        );
      }),
    [summary, initial, leaveStartKey, holidayKeySet],
  );

  const policyWarnings = selectedConfig
    ? getPolicyWarnings(selectedConfig, {
        days: requestedDays,
        paidLeaveAvailable: summary?.totals?.paidAvailable || 0,
      })
    : [];
  const medicalCertificateRequired = policyWarnings.includes(
    POLICY_FLAGS.MEDICAL_CERTIFICATE_REQUIRED,
  );
  const paidLeaveWarning = policyWarnings.includes(POLICY_FLAGS.PAID_LEAVE_AVAILABLE);
  const serviceNotMet =
    Boolean(selectedType) &&
    selectedType?.minServiceDays != null &&
    selectedType?.eligible === false;

  const reasonChars = (form.reason || "").length;
  const reasonWords = countWords(form.reason);
  const reasonTooLong = reasonChars > REASON_MAX_CHARS || reasonWords > REASON_MAX_WORDS;

  const setField = (patch: Partial<typeof form>) => {
    setForm((prev) => ({ ...prev, ...patch }));
    setLocalError(null);
  };

  const handleLeaveTypeChange = (key: string) => {
    setForm((prev) => ({
      ...prev,
      leaveTypeKey: key,
      compOffWorkedDate: "",
      holidayName: "",
    }));
  };

  const handleSubmit = () => {
    if (!selectedConfig) return setLocalError("Please select a leave type.");
    const start = form.isMultiple ? form.fromDate : form.singleDate;
    const end = form.isMultiple ? form.toDate : form.singleDate;

    if (!start || !end) return setLocalError("Please select valid dates.");
    if (start > end) {
      return setLocalError("To date cannot be before from date.");
    }
    if (isCompOffSelected) {
      if (!form.compOffWorkedDate) {
        return setLocalError("Select the comp-off credit you want to use.");
      }
      const creditIsEligible = availableCompOffCredits.some(
        (credit) => toDateKey(credit.workedDate) === form.compOffWorkedDate,
      );
      if (!creditIsEligible) {
        return setLocalError("No comp-off credit is available for that day.");
      }
    }
    if (selectedConfig.holidayNameRequired && !form.holidayName.trim()) {
      return setLocalError("Enter the name of the approved holiday.");
    }
    if (reasonTooLong) {
      return setLocalError(
        `Keep the leave reason within ${REASON_MAX_WORDS} words and ${REASON_MAX_CHARS} characters.`,
      );
    }
    const parsedStart = parseDateOnly(start);
    const parsedEnd = parseDateOnly(end);
    const days = daysInclusive(parsedStart, parsedEnd);
    if (!parsedStart || !parsedEnd || !days) return setLocalError("Please select valid dates.");

    if (
      selectedConfig.maxConsecutiveDays != null &&
      days > Number(selectedConfig.maxConsecutiveDays) &&
      !selectedConfig.softMaxConsecutive
    ) {
      return setLocalError(
        `${selectedConfig.name} is limited to ${selectedConfig.maxConsecutiveDays} consecutive days.`,
      );
    }
    if (selectedConfig.maxConsecutiveMonths != null) {
      const maxEnd = getMaxEndDateForMonths(parsedStart, selectedConfig.maxConsecutiveMonths);
      if (maxEnd && parsedEnd > maxEnd) {
        return setLocalError(
          `${selectedConfig.name} is limited to ${selectedConfig.maxConsecutiveMonths} months per request.`,
        );
      }
    }
    if (
      selectedConfig.quotaPeriod === QUOTA_PERIODS.PER_EVENT &&
      Number(selectedConfig.annualQuota) > 0 &&
      days > Number(selectedConfig.annualQuota)
    ) {
      return setLocalError(
        `${selectedConfig.name} is limited to ${selectedConfig.annualQuota} days per event.`,
      );
    }

    const requestedYear = parsedStart.getUTCFullYear();
    if (
      selectedType &&
      selectedType.available != null &&
      requestedYear === summary?.year &&
      [QUOTA_PERIODS.FINANCIAL_YEAR, QUOTA_PERIODS.CALENDAR_YEAR].includes(
        selectedConfig.quotaPeriod as typeof QUOTA_PERIODS.CALENDAR_YEAR,
      ) &&
      days > Number(selectedType.available)
    ) {
      return setLocalError(
        `Only ${selectedType.available} day(s) of ${selectedConfig.name} are available.`,
      );
    }
    if (!initial && selectedType?.quarters?.length && requestedYear === summary?.year) {
      const requestedQuarterSplit = splitDaysByQuarter(parsedStart, parsedEnd);
      for (const [quarterKey, requestedQty] of Object.entries(requestedQuarterSplit)) {
        const [quarterYear, rawQuarter] = quarterKey.split("-");
        if (Number(quarterYear) !== summary?.year) continue;
        const quarterData =
          selectedType.quarters[Number(String(rawQuarter).replace("Q", "")) - 1];
        if (!quarterData || quarterData.available == null) continue;
        if (requestedQty > quarterData.available) {
          return setLocalError(
            `Only ${quarterData.available} day(s) of ${selectedConfig.name} are available in ${formatQuarterKey(quarterKey)}.`,
          );
        }
      }
    }

    const startKey = start;
    const endKey = end;
    onSubmit({
      type: selectedConfig.name,
      leaveTypeKey: selectedConfig.key,
      startDate: startKey,
      endDate: endKey,
      singleDate: form.isMultiple ? "" : form.singleDate,
      dates: form.isMultiple
        ? `${formatDate(startKey)} to ${formatDate(endKey)}`
        : formatDate(startKey),
      compOffWorkedDate: isCompOffSelected ? form.compOffWorkedDate || null : null,
      holidayName: form.holidayName || null,
      reason: form.reason,
    });
  };

  const typeOptions = active.map((config) => ({
    label: `${config.name}${config.code ? ` (${config.code})` : ""}`,
    value: config.key,
  }));

  const compOffOptions = availableCompOffCredits.map((credit) => ({
    label: `${formatDate(credit.workedDate)} · expires ${formatDate(credit.expiresAt)}`,
    value: toDateKey(credit.workedDate),
  }));

  return (
    <View style={{ gap: 4 }}>
      {localError || error ? <ErrorNotice message={localError || error || "Something went wrong."} /> : null}

      <WebSelectField
        label="Leave Type"
        required
        value={form.leaveTypeKey}
        options={typeOptions}
        onChange={handleLeaveTypeChange}
        placeholder="Select leave type"
        searchable={false}
      />

      {selectedConfig?.policyNote ? (
        <View style={styles.noteBox}>
          <Text style={styles.noteText}>{selectedConfig.policyNote}</Text>
        </View>
      ) : null}

      {isCompOffSelected ? (
        <View style={{ marginTop: 8 }}>
          {availableCompOffCredits.length > 0 ? (
            <WebSelectField
              label="Worked On (Non-Working Day)"
              required
              value={form.compOffWorkedDate}
              options={compOffOptions}
              onChange={(value) => setField({ compOffWorkedDate: value })}
              placeholder="Select a worked day"
              searchable={false}
            />
          ) : (
            <View style={styles.warningBox}>
              <Text style={styles.warningText}>
                No comp-off credit is available
                {leaveStartKey ? " before the selected leave date" : ""}. Comp-off is granted
                automatically when you check in on a Sunday or public holiday.
              </Text>
            </View>
          )}
          <Text style={styles.hintText}>
            {availableCompOffCredits.length > 0
              ? "Pick the day you worked on a weekly off or public holiday. Your approver verifies official duty."
              : `Compensatory leave must be availed within ${selectedConfig?.validityDays || 90} days of the worked date.`}
          </Text>
        </View>
      ) : null}

      {selectedConfig?.holidayNameRequired ? (
        <WebTextField
          label="Approved Holiday Name"
          required
          value={form.holidayName}
          onChangeText={(value) => setField({ holidayName: value })}
          placeholder="Enter the holiday from the approved list"
          hint="Restricted Holidays are subject to program requirements and approver verification."
        />
      ) : null}

      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => setField({ isMultiple: !form.isMultiple })}
        style={styles.checkboxRow}
      >
        <View style={[styles.checkbox, form.isMultiple && styles.checkboxChecked]}>
          {form.isMultiple ? <MaterialIcons name="check" size={14} color="#fff" /> : null}
        </View>
        <Text style={styles.checkboxLabel}>Multiple Days</Text>
      </TouchableOpacity>

      {form.isMultiple ? (
        <View style={styles.dateRow}>
          <View style={{ flex: 1, minWidth: 140 }}>
            <WebDateField
              label="From Date"
              required
              value={form.fromDate}
              onChange={(value) => setField({ fromDate: value })}
            />
          </View>
          <View style={{ flex: 1, minWidth: 140 }}>
            <WebDateField
              label="To Date"
              required
              value={form.toDate}
              onChange={(value) => setField({ toDate: value })}
            />
          </View>
        </View>
      ) : (
        <WebDateField
          label="Select Date"
          required
          value={form.singleDate}
          onChange={(value) => setField({ singleDate: value })}
        />
      )}

      {requestedDays > 0 ? (
        <Text style={styles.durationText}>
          Requested duration: <Text style={styles.boldText}>{requestedDays} day(s)</Text>
        </Text>
      ) : null}

      {medicalCertificateRequired ? (
        <View style={styles.dangerBox}>
          <Text style={styles.dangerText}>
            {selectedConfig?.name} exceeding {selectedConfig?.medicalCertificateAfterDays}{" "}
            consecutive days requires a medical certificate to be submitted at the office.
          </Text>
        </View>
      ) : null}

      {paidLeaveWarning ? (
        <View style={styles.warningBox}>
          <Text style={styles.warningText}>
            You still have {summary?.totals?.paidAvailable ?? 0} day(s) of paid leave available.
            Unpaid leave is subject to management approval.
          </Text>
        </View>
      ) : null}

      {serviceNotMet ? (
        <View style={styles.dangerBox}>
          <Text style={styles.dangerText}>
            {selectedType?.serviceDays == null
              ? "Your date of joining is not set. Please contact HR before applying for this leave."
              : `${selectedConfig?.name} requires at least ${selectedType?.minServiceDays} days of service. You have completed ${selectedType?.serviceDays} days.`}
          </Text>
        </View>
      ) : null}

      <View style={styles.reasonHeader}>
        <Text style={styles.reasonLabel}>Reason</Text>
        <Text style={[styles.reasonCounter, reasonTooLong && { color: UI.danger }]}>
          {reasonChars}/{REASON_MAX_CHARS} characters · {reasonWords}/{REASON_MAX_WORDS} words
        </Text>
      </View>
      <WebTextField
        value={form.reason}
        onChangeText={(value) => setField({ reason: value })}
        placeholder="Provide details..."
        multiline
        maxLength={REASON_MAX_CHARS}
        error={
          reasonTooLong
            ? `Please keep the reason within ${REASON_MAX_WORDS} words and ${REASON_MAX_CHARS} characters.`
            : null
        }
        hint="A concise reason helps approvers respond faster."
      />

      <View style={styles.footer}>
        {onCancel ? (
          <Button title="Cancel" variant="secondary" onPress={onCancel} style={{ flex: 1 }} />
        ) : null}
        <Button
          title={submitting ? (initial ? "Saving..." : "Submitting...") : submitLabel}
          onPress={handleSubmit}
          loading={submitting}
          disabled={submitting || (isCompOffSelected && availableCompOffCredits.length === 0)}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  noteBox: { backgroundColor: "#f1f5f9", borderRadius: 10, padding: 11, marginBottom: 14 },
  noteText: { fontSize: 12, lineHeight: 18, color: "#475569" },
  warningBox: { backgroundColor: "#fffbeb", borderWidth: 1, borderColor: "#fde68a", borderRadius: 10, padding: 10, marginBottom: 10 },
  warningText: { fontSize: 12, lineHeight: 17, color: "#92400e" },
  dangerBox: { backgroundColor: "#fff1f2", borderWidth: 1, borderColor: "#fecdd3", borderRadius: 10, padding: 10, marginBottom: 10 },
  dangerText: { fontSize: 12, lineHeight: 17, color: "#9f1239" },
  hintText: { fontSize: 12, lineHeight: 17, color: UI.muted, marginBottom: 12 },
  checkboxRow: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 8, marginBottom: 4 },
  checkbox: { width: 21, height: 21, borderRadius: 5, borderWidth: 1.5, borderColor: "#94a3b8", alignItems: "center", justifyContent: "center", backgroundColor: "#fff" },
  checkboxChecked: { backgroundColor: UI.primary, borderColor: UI.primary },
  checkboxLabel: { fontSize: 14, fontWeight: "700", color: UI.text },
  dateRow: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  durationText: { fontSize: 12, color: UI.muted, marginBottom: 12 },
  boldText: { fontWeight: "800", color: UI.text },
  reasonHeader: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 6, marginTop: 6, marginBottom: 6 },
  reasonLabel: { fontSize: 12, fontWeight: "700", color: UI.muted, textTransform: "uppercase" },
  reasonCounter: { fontSize: 11.5, fontWeight: "600", color: UI.muted },
  footer: { flexDirection: "row", gap: 10, marginTop: 6, marginBottom: 8 },
});
