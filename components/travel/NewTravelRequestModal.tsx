import { TravelModalFooter } from "@/components/travel/TravelModalFooter";
import { WebDateField, WebTextField } from "@/components/ui/FormFields";
import { WebModal } from "@/components/ui/WebModal";
import { useToast } from "@/context/ToastContext";
import { errorMessage } from "@/lib/format";
import {
  travelApi,
  validateTravelAmount,
  validateTravelDateOrder,
  type TravelRequest,
} from "@/lib/services/travel";
import React, { useState } from "react";

const EMPTY_FORM = {
  destination: "",
  purpose: "",
  startDate: "",
  endDate: "",
  expectedExpenses: "",
};

/** New Travel Request modal — exact fields, validation and copy of the web modal. */
export function NewTravelRequestModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (request: TravelRequest) => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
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
      const response = await travelApi.create({
        destination: form.destination.trim(),
        purpose: form.purpose.trim(),
        startDate: form.startDate,
        endDate: form.endDate,
        expectedExpenses: parseFloat(form.expectedExpenses) || 0,
      });
      setSubmitting(false);
      onCreated(response.data);
      toast.success("Travel request submitted!");
      onClose();
    } catch (error) {
      setSubmitting(false);
      toast.error(errorMessage(error, "An error occurred"));
    }
  };

  return (
    <WebModal
      visible
      title="New Travel Request"
      subtitle="Submit a trip for approval."
      icon="flight"
      onClose={onClose}
      footer={
        <TravelModalFooter
          onCancel={onClose}
          onSubmit={() => void submit()}
          submitTitle={submitting ? "Submitting..." : "Submit Request"}
          loading={submitting}
        />
      }
    >
      <WebTextField
        label="Destination"
        placeholder="e.g. Guwahati, Assam"
        value={form.destination}
        onChangeText={(destination) => setForm({ ...form, destination })}
      />
      <WebTextField
        label="Purpose"
        placeholder="e.g. Teacher training workshop"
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
        placeholder="e.g. 5000"
        keyboardType="decimal-pad"
        value={form.expectedExpenses}
        onChangeText={(expectedExpenses) => setForm({ ...form, expectedExpenses })}
      />
    </WebModal>
  );
}
