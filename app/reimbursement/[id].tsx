import ReimbursementReviewPanel from "@/components/reimbursements/ReimbursementReviewPanel";
import ReimbursementSummary from "@/components/reimbursements/ReimbursementSummary";
import {
  Button,
  ErrorNotice,
  LoadingState,
  StackScreen,
  UI,
} from "@/components/ui/kit";
import { errorMessage } from "@/lib/format";
import {
  canApproveClaim,
  canDeleteClaim,
  canEditClaim,
  canManageRead,
  canReimburseClaim,
  canVerifyClaim,
  isReimbursementAdmin,
  type ReimbursementAccess,
} from "@/lib/reimbursements/rules";
import { reimbursementsApi, type Reimbursement } from "@/lib/services/reimbursements";
import { useAuth } from "@/lib/useAuth";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";

export default function ReimbursementDetailScreen() {
  const params = useLocalSearchParams<{ id?: string; scope?: string }>();
  const id = typeof params.id === "string" ? params.id : null;
  const scopeParam = typeof params.scope === "string" ? params.scope : null;
  const router = useRouter();
  const { user, can } = useAuth();
  const access: ReimbursementAccess = {
    userId: user?.id,
    roleName: user?.roleName,
    can,
  };
  const admin = isReimbursementAdmin(access);
  const canManage = canManageRead(access);

  const [claim, setClaim] = useState<Reimbursement | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!id) {
        setError("Claim not found.");
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      setError(null);
      try {
        const response = await reimbursementsApi.get(id);
        setClaim(response.data);
      } catch (err) {
        setError(errorMessage(err, "Could not load this reimbursement claim."));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id],
  );

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <StackScreen inShell title="Reimbursement Claim" onBack={() => router.back()}>
        <LoadingState label="Loading claim..." />
      </StackScreen>
    );
  }

  if (!claim || error) {
    return (
      <StackScreen inShell title="Reimbursement Claim" onBack={() => router.back()}>
        <ErrorNotice message={error || "Claim not found."} onRetry={() => void load()} />
      </StackScreen>
    );
  }

  const isOwner = claim.userId === user?.id;
  const editAllowed = canEditClaim(access, claim);
  const isManageContext =
    admin || (canManage && !isOwner) || scopeParam === "manage";
  const canVerify = canVerifyClaim(access, claim);
  const canApprove = canApproveClaim(access, claim);
  const canReimburse = canReimburseClaim(access, claim);
  const deleteAllowed = isManageContext && canDeleteClaim(access);

  const remove = () => {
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
              if (router.canGoBack()) router.back();
              else router.replace("/Reimbursement Management?scope=manage" as never);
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
    <StackScreen
      inShell
      title={isManageContext ? "Review Reimbursement" : "Reimbursement Details"}
      subtitle={`Submitted by ${claim.user?.name || "staff member"}`}
      onBack={() => router.back()}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        void load(true);
      }}
      right={
        editAllowed ? (
          <Button
            title="Edit"
            icon="edit"
            compact
            variant="secondary"
            onPress={() =>
              router.push(
                `/reimbursement/new?id=${encodeURIComponent(claim.id)}` as never,
              )
            }
          />
        ) : undefined
      }
    >
      {success ? (
        <View style={styles.successBox}>
          <Text style={styles.successText}>{success}</Text>
        </View>
      ) : null}
      {deleteError ? <ErrorNotice message={deleteError} /> : null}

      <ReimbursementSummary reimbursement={claim} />

      {isManageContext ? (
        <View style={styles.workflow}>
          {claim.status === "PENDING" && !canApprove && !canVerify ? (
            <View style={styles.notice}>
              <Text style={styles.noticeText}>
                {claim.userId === user?.id
                  ? "You cannot verify your own claim. A manager or accountant will review it."
                  : "You have view-only access to this claim. A manager or accountant with write access can verify it."}
              </Text>
            </View>
          ) : null}
          {claim.status === "VERIFIED" && !canApprove ? (
            <View style={[styles.notice, styles.violetNotice]}>
              <Text style={[styles.noticeText, { color: "#5b21b6" }]}>
                This claim is verified and waiting for Executive Director approval.
              </Text>
            </View>
          ) : null}
          {claim.status === "APPROVED" && !canReimburse ? (
            <View style={styles.notice}>
              <Text style={styles.noticeText}>
                This claim is approved. Payment is recorded by the Executive Director or Accountant.
              </Text>
            </View>
          ) : null}

          <ReimbursementReviewPanel
            key={claim.id}
            claim={claim}
            access={access}
            onUpdated={(updated, message) => {
              setClaim(updated);
              setSuccess(message);
            }}
          />

          {deleteAllowed ? (
            <Button
              title={deleting ? "Deleting..." : "Delete Claim"}
              icon="delete-outline"
              variant="danger"
              loading={deleting}
              onPress={remove}
            />
          ) : null}
        </View>
      ) : null}
    </StackScreen>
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
