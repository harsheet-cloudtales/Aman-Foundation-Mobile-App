import { ModalFooterButtons } from "@/components/ui/ModalFooterButtons";
import { WebModal } from "@/components/ui/WebModal";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import type { ReimbursementAccess } from "@/lib/reimbursements/rules";
import {
  buildReimbursementFormData,
  reimbursementsApi,
  type Reimbursement,
  type ReimbursementFormValues,
} from "@/lib/services/reimbursements";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { ErrorNotice, UI } from "@/components/ui/kit";
import ReimbursementForm, {
  type DefaultBankDetails,
  type PickedFile,
  type ReimbursementFormHandle,
} from "./ReimbursementForm";

interface ProfileBankResponse {
  success: boolean;
  data?: {
    bankName?: string | null;
    bankAccountNo?: string | null;
    bankIfsc?: string | null;
  };
}

/** Standard app modal for creating or editing a reimbursement claim. */
export default function ReimbursementClaimModal({
  editId,
  access,
  onClose,
  onSaved,
}: {
  editId: string | null;
  access: ReimbursementAccess;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const formRef = useRef<ReimbursementFormHandle>(null);
  const [initialData, setInitialData] = useState<Reimbursement | null>(null);
  const [defaultBank, setDefaultBank] = useState<DefaultBankDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setLoadError(null);
      setError(null);
      setInitialData(null);
      try {
        if (!editId) {
          try {
            const response =
              await api.get<ProfileBankResponse>("/api/users/profile");
            if (!cancelled && response.success && response.data) {
              setDefaultBank({
                bankName: response.data.bankName,
                bankAccountNo: response.data.bankAccountNo,
                bankIfsc: response.data.bankIfsc,
              });
            }
          } catch {
            // Bank details are optional; the form stays usable without prefill.
          }
          return;
        }

        const response = await reimbursementsApi.get(editId);
        const claim = response.data;
        if (claim.userId !== access.userId) {
          throw new Error("You can only edit your own claims.");
        }
        if (claim.status !== "PENDING") {
          throw new Error("Only pending claims can be edited.");
        }
        if (!cancelled) setInitialData(claim);
      } catch (err) {
        if (!cancelled) {
          setLoadError(errorMessage(err, "Failed to load claim."));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [editId, reloadKey, access.userId]);

  const submitForm = useCallback(
    async (
      values: ReimbursementFormValues,
      files: Record<number, PickedFile[]>,
    ) => {
      setSaving(true);
      setError(null);
      try {
        const form = buildReimbursementFormData(values, files);
        if (editId) {
          await reimbursementsApi.update(editId, form);
        } else {
          await reimbursementsApi.create(form);
        }
        setSaving(false);
        onSaved(
          editId
            ? "Reimbursement claim updated."
            : "Reimbursement claim submitted.",
        );
      } catch (err) {
        setSaving(false);
        setError(
          errorMessage(
            err,
            editId
              ? "Could not update reimbursement claim."
              : "Could not submit reimbursement claim.",
          ),
        );
      }
    },
    [editId, onSaved],
  );

  const isEdit = Boolean(editId);
  const canSubmit = !loading && !loadError;

  return (
    <WebModal
      visible
      title={isEdit ? "Edit Reimbursement Claim" : "New Reimbursement Claim"}
      subtitle="Add itemized expenses, optionally attach receipts and submit the claim for approval."
      icon="receipt-long"
      onClose={onClose}
      footer={
        <ModalFooterButtons
          primaryTitle={saving ? "Saving..." : isEdit ? "Update Claim" : "Submit Claim"}
          onPrimary={() => formRef.current?.submit()}
          primaryLoading={saving}
          primaryDisabled={!canSubmit}
          secondaryTitle="Cancel"
          onSecondary={onClose}
        />
      }
    >
      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={UI.primary} />
          <Text style={styles.loadingText}>Loading claim...</Text>
        </View>
      ) : loadError ? (
        <View style={styles.errorBody}>
          <ErrorNotice
            message={loadError}
            onRetry={() => setReloadKey((key) => key + 1)}
          />
        </View>
      ) : (
        <ReimbursementForm
          key={editId || "new"}
          ref={formRef}
          initial={initialData}
          defaultBank={defaultBank}
          error={error}
          onSubmit={(values, files) => {
            void submitForm(values, files);
          }}
        />
      )}
    </WebModal>
  );
}

const styles = StyleSheet.create({
  centered: {
    minHeight: 180,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  loadingText: { fontSize: 13, color: UI.muted },
  errorBody: { paddingVertical: 8 },
});
