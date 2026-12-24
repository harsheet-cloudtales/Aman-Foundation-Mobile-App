import { ModalFooterButtons } from "@/components/ui/ModalFooterButtons";
import { WebModal } from "@/components/ui/WebModal";
import { ErrorNotice, UI } from "@/components/ui/kit";
import { errorMessage } from "@/lib/format";
import {
  canApproveClaim,
  canDeleteClaim,
  canEditClaim,
  canReimburseClaim,
  canVerifyClaim,
  type ReimbursementAccess,
} from "@/lib/reimbursements/rules";
import {
  reimbursementsApi,
  type Reimbursement,
} from "@/lib/services/reimbursements";
import React, { useEffect, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import ReimbursementReviewPanel from "./ReimbursementReviewPanel";
import ReimbursementSummary from "./ReimbursementSummary";

/** Standard app modal for viewing a claim and completing review actions. */
export default function ReimbursementReviewSheet({
  visible,
  claim,
  access,
  mode,
  onClose,
  onClaimUpdated,
  onDeleted,
  onEdit,
}: {
  visible: boolean;
  claim: Reimbursement | null;
  access: ReimbursementAccess;
  mode: "self" | "manage";
  onClose: () => void;
  onClaimUpdated: (claim: Reimbursement, message?: string) => void;
  onDeleted: (claimId: string) => void;
  onEdit?: (claim: Reimbursement) => void;
}) {
  const [success, setSuccess] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    setSuccess(null);
    setDeleteError(null);
    setDeleting(false);
  }, [claim?.id, visible]);

  if (!claim) return null;

  const isManageMode = mode === "manage";
  const canVerify = canVerifyClaim(access, claim);
  const canApprove = canApproveClaim(access, claim);
  const canReimburse = canReimburseClaim(access, claim);
  const canDelete = isManageMode && canDeleteClaim(access);
  const canEdit = !isManageMode && canEditClaim(access, claim);

  const handleUpdated = (updated: Reimbursement, message?: string) => {
    setSuccess(message || null);
    onClaimUpdated(updated, message);
  };

  const handleDelete = () => {
    if (deleting) return;
    Alert.alert(
      "Delete reimbursement claim?",
      `This will permanently delete "${claim.title || "this claim"}". This action cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setDeleting(true);
            setDeleteError(null);
            try {
              await reimbursementsApi.remove(claim.id);
              onDeleted(claim.id);
            } catch (err) {
              setDeleteError(errorMessage(err, "Failed to delete claim."));
            } finally {
              setDeleting(false);
            }
          },
        },
      ],
    );
  };

  return (
    <WebModal
      visible={visible}
      title={isManageMode ? "Review Reimbursement" : "Reimbursement Details"}
      subtitle={`Submitted by ${claim.user?.name || "staff member"}`}
      icon="receipt-long"
      onClose={onClose}
      footer={
        canDelete ? (
          <ModalFooterButtons
            primaryTitle={deleting ? "Deleting..." : "Delete Claim"}
            primaryVariant="danger"
            primaryLoading={deleting}
            onPrimary={handleDelete}
            secondaryTitle="Close"
            onSecondary={onClose}
          />
        ) : canEdit ? (
          <ModalFooterButtons
            primaryTitle="Edit Claim"
            onPrimary={() => onEdit?.(claim)}
            secondaryTitle="Close"
            onSecondary={onClose}
          />
        ) : (
          <ModalFooterButtons
            primaryTitle="Close"
            onPrimary={onClose}
            secondaryTitle={null}
            onSecondary={onClose}
          />
        )
      }
    >
      {success ? (
        <View style={styles.successBox}>
          <Text style={styles.successText}>{success}</Text>
        </View>
      ) : null}
      {deleteError ? <ErrorNotice message={deleteError} /> : null}

      <ReimbursementSummary reimbursement={claim} />

      {isManageMode ? (
        <View style={styles.workflow}>
          {claim.status === "PENDING" && !canApprove && !canVerify ? (
            <View style={styles.notice}>
              <Text style={styles.noticeText}>
                {claim.userId === access.userId
                  ? "You cannot verify your own claim. A manager or accountant will review it."
                  : "You have view-only access to this claim. A manager or accountant with write access can verify it."}
              </Text>
            </View>
          ) : null}

          {claim.status === "VERIFIED" && !canApprove ? (
            <View style={[styles.notice, styles.violetNotice]}>
              <Text style={[styles.noticeText, { color: "#5b21b6" }]}>
                This claim is verified and waiting for Executive Director
                approval.
              </Text>
            </View>
          ) : null}

          {claim.status === "APPROVED" && !canReimburse ? (
            <View style={styles.notice}>
              <Text style={styles.noticeText}>
                This claim is approved. Payment is recorded by the Executive
                Director or Accountant.
              </Text>
            </View>
          ) : null}

          <ReimbursementReviewPanel
            key={claim.id}
            claim={claim}
            access={access}
            onUpdated={handleUpdated}
          />
        </View>
      ) : null}
    </WebModal>
  );
}

const styles = StyleSheet.create({
  successBox: {
    backgroundColor: "#ecfdf5",
    borderWidth: 1,
    borderColor: "#a7f3d0",
    borderRadius: 10,
    padding: 11,
    marginBottom: 12,
  },
  successText: { color: "#047857", fontSize: 13, fontWeight: "700" },
  workflow: { marginTop: 18, gap: 14 },
  notice: {
    borderWidth: 1,
    borderColor: "#e2e8f0",
    backgroundColor: "#f8fafc",
    borderRadius: 10,
    padding: 11,
  },
  violetNotice: { borderColor: "#ddd6fe", backgroundColor: "#f5f3ff" },
  noticeText: { fontSize: 12, color: UI.muted, lineHeight: 18 },
});
