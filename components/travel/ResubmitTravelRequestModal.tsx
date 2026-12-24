import { TravelModalFooter } from "@/components/travel/TravelModalFooter";
import { WebDateField, WebTextField } from "@/components/ui/FormFields";
import { WebModal } from "@/components/ui/WebModal";
import { useToast } from "@/context/ToastContext";
import { errorMessage, toIsoDateOnly } from "@/lib/format";
import {
  travelApi,
  validateTravelAmount,
  validateTravelDateOrder,
  type TravelRequest,
} from "@/lib/services/travel";
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

/** Fix & Resubmit modal for a REVERTED request. */
export function ResubmitTravelRequestModal({
  request,
  onClose,
  onResubmitted,
}: {
  request: TravelRequest;
  onClose: () => void;
  onResubmitted: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState({
    destination: request.destination || "",
    purpose: request.purpose || "",
    startDate: toIsoDateOnly(request.startDate),
    endDate: toIsoDateOnly(request.endDate),
    expectedExpenses:
      request.expectedExpenses === null || request.expectedExpenses === undefined
        ? ""
        : String(request.expectedExpenses),
  });
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (
      !form.destination.trim() ||
      !form.purpose.trim() ||
      !form.startDate ||
      !form.endDate
    ) {
      toast.error("Destination, Purpose, Start Date and End Date are required.");
      return;
    }

    const validationMessage =
      validateTravelDateOrder(form.startDate, form.endDate) ||
      validateTravelAmount(form.expectedExpenses, { min: 0 });
    if (validationMessage) {
      toast.error(validationMessage);
      return;
    }

    setSubmitting(true);
    try {
      await travelApi.resubmit(request.id, {
        destination: form.destination.trim(),
        purpose: form.purpose.trim(),
        startDate: form.startDate,
        endDate: form.endDate,
        expectedExpenses: parseFloat(form.expectedExpenses) || 0,
      });
      setSubmitting(false);
      onResubmitted();
      toast.success("Request resubmitted for approval");
      onClose();
    } catch (error) {
      setSubmitting(false);
      toast.error(errorMessage(error, "An error occurred"));
    }
  };

  return (
    <WebModal
      visible
      title="Fix & Resubmit Request"
      subtitle={`Travel request to ${request.destination || "destination"}`}
      icon="edit-note"
      onClose={onClose}
      footer={
        <TravelModalFooter
          onCancel={onClose}
          onSubmit={() => void submit()}
          submitTitle={submitting ? "Resubmitting..." : "Resubmit Request"}
          loading={submitting}
        />
      }
    >
      {request.revertReason ? (
        <View style={styles.reasonBox}>
          <Text style={styles.reasonHeading}>REQUESTED CHANGES</Text>
          <Text style={styles.reasonText}>{request.revertReason}</Text>
        </View>
      ) : null}
      <WebTextField
        label="Destination"
        value={form.destination}
        onChangeText={(destination) => setForm({ ...form, destination })}
      />
      <WebTextField
        label="Purpose"
        value={form.purpose}
        onChangeText={(purpose) => setForm({ ...form, purpose })}
      />
      <WebDateField
        label="Start Date"
        value={form.startDate}
        onChange={(startDate) => setForm({ ...form, startDate })}
      />
      <WebDateField
        label="End Date"
        value={form.endDate}
        min={form.startDate || undefined}
        onChange={(endDate) => setForm({ ...form, endDate })}
      />
      <WebTextField
        label="Expected Expenses (INR)"
        keyboardType="decimal-pad"
        value={form.expectedExpenses}
        onChangeText={(expectedExpenses) => setForm({ ...form, expectedExpenses })}
      />
    </WebModal>
  );
}

const styles = StyleSheet.create({
  reasonBox: {
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "#fde68a",
    borderRadius: 8,
    padding: 12,
    marginBottom: 14,
  },
  reasonHeading: {
    fontSize: 11,
    fontWeight: "800",
    color: "#b45309",
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  reasonText: { fontSize: 12.5, color: "#78350f", lineHeight: 18 },
});
