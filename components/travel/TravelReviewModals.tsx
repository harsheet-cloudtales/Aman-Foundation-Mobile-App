import { TravelModalFooter } from "@/components/travel/TravelModalFooter";
import { WebTextField } from "@/components/ui/FormFields";
import { WebModal } from "@/components/ui/WebModal";
import { useToast } from "@/context/ToastContext";
import { errorMessage } from "@/lib/format";
import { travelApi, type TravelRequest } from "@/lib/services/travel";
import React, { useState } from "react";

/** Reject Travel Request modal from Travel Management. */
export function RejectTravelRequestModal({
  request,
  onClose,
  onUpdated,
}: {
  request: TravelRequest;
  onClose: () => void;
  onUpdated: (request: TravelRequest) => void;
}) {
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (!reason.trim()) {
      toast.error("Rejection reason is required when rejecting");
      return;
    }
    setSubmitting(true);
    try {
      const response = await travelApi.review(request.id, {
        status: "REJECTED",
        rejectionReason: reason,
      });
      setSubmitting(false);
      onUpdated(response.data);
      toast.success("Request rejected");
      onClose();
    } catch (error) {
      setSubmitting(false);
      toast.error(errorMessage(error, "Failed to reject"));
    }
  };

  return (
    <WebModal
      visible
      title="Reject Travel Request"
      subtitle="The requester will see your reason."
      icon="cancel"
      onClose={onClose}
      footer={
        <TravelModalFooter
          onCancel={onClose}
          onSubmit={() => void submit()}
          submitTitle={submitting ? "Submitting..." : "Confirm Rejection"}
          variant="danger"
          loading={submitting}
        />
      }
    >
      <WebTextField
        label="Rejection Reason"
        placeholder="Provide a reason for rejection..."
        value={reason}
        onChangeText={setReason}
        multiline
      />
    </WebModal>
  );
}

/** Send Back for Changes modal from Travel Management. */
export function SendBackTravelRequestModal({
  request,
  onClose,
  onUpdated,
}: {
  request: TravelRequest;
  onClose: () => void;
  onUpdated: (request: TravelRequest) => void;
}) {
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (!reason.trim()) {
      toast.error("Remarks are required when sending a request back");
      return;
    }
    setSubmitting(true);
    try {
      const response = await travelApi.review(request.id, {
        status: "REVERTED",
        revertReason: reason,
      });
      setSubmitting(false);
      onUpdated(response.data);
      toast.success("Request sent back for changes");
      onClose();
    } catch (error) {
      setSubmitting(false);
      toast.error(errorMessage(error, "Failed to send request back"));
    }
  };

  return (
    <WebModal
      visible
      title="Send Back for Changes"
      subtitle="The requester can edit the details and resubmit."
      icon="undo"
      onClose={onClose}
      footer={
        <TravelModalFooter
          onCancel={onClose}
          onSubmit={() => void submit()}
          submitTitle={submitting ? "Submitting..." : "Send Back"}
          variant="warningDark"
          loading={submitting}
        />
      }
    >
      <WebTextField
        label="What needs to change?"
        placeholder="e.g. Please reduce the expected expenses and attach the invitation letter."
        value={reason}
        onChangeText={setReason}
        multiline
      />
    </WebModal>
  );
}
