import { LeaveDetailsPanel } from "@/components/leaves/LeaveDetailsPanel";
import { ErrorNotice, LoadingState, StackScreen, UI } from "@/components/ui/kit";
import { WebModal } from "@/components/ui/WebModal";
import { WebTextField } from "@/components/ui/FormFields";
import { useToast } from "@/context/ToastContext";
import { errorMessage } from "@/lib/format";
import { canReviewLeaves } from "@/lib/leavePermissions";
import { leavesApi, type Leave } from "@/lib/services/leaves";
import { useAuth } from "@/lib/useAuth";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

export default function LeaveDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const toast = useToast();
  const canReview = canReviewLeaves(user?.roleName);

  const [leave, setLeave] = useState<Leave | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [rejectError, setRejectError] = useState<string | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!id) return;
      if (!silent) setLoading(true);
      setError(null);
      try {
        const response = await leavesApi.get(String(id));
        setLeave(response.data);
      } catch (err) {
        setError(errorMessage(err, "Could not load this leave request."));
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

  const isOwner = leave?.userId === user?.id;
  const pending = leave?.status === "PENDING";
  const canAct = canReview && !isOwner && pending;

  const approve = async () => {
    if (!leave) return;
    setBusy(true);
    try {
      await leavesApi.review(leave.id, "APPROVED");
      toast.success("Leave approved successfully");
      router.back();
    } catch (err) {
      toast.error(errorMessage(err, "Failed to update leave"));
    } finally {
      setBusy(false);
    }
  };

  const openReject = () => {
    setReason("");
    setRejectError(null);
    setRejectOpen(true);
  };

  const submitRejection = async () => {
    if (!leave) return;
    if (!reason.trim()) {
      setRejectError("Rejection reason is required.");
      return;
    }
    setBusy(true);
    setRejectError(null);
    try {
      await leavesApi.review(leave.id, "REJECTED", reason);
      setRejectOpen(false);
      toast.success("Leave rejected successfully");
      router.back();
    } catch (err) {
      setRejectError(errorMessage(err, "Failed to update leave"));
      toast.error(errorMessage(err, "Failed to update leave"));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <StackScreen title="Leave Details" onBack={() => router.back()}>
        <LoadingState label="Loading leave..." />
      </StackScreen>
    );
  }

  if (!leave || error) {
    return (
      <StackScreen title="Leave Details" onBack={() => router.back()}>
        <ErrorNotice message={error || "Leave request not found."} onRetry={() => void load()} />
      </StackScreen>
    );
  }

  return (
    <StackScreen
      title="Leave Details"
      subtitle={leave.user?.name || "Unknown applicant"}
      onBack={() => router.back()}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        void load(true);
      }}
    >
      <View style={styles.card}>
        <LeaveDetailsPanel leave={leave} />
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => router.back()}
          style={styles.closeButton}
        >
          <Text style={styles.closeButtonText}>Close</Text>
        </TouchableOpacity>
        {canAct ? (
          <>
            <TouchableOpacity
              activeOpacity={0.75}
              disabled={busy}
              onPress={openReject}
              style={[styles.rejectButton, busy && { opacity: 0.6 }]}
            >
              <Text style={styles.rejectButtonText}>Reject</Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.75}
              disabled={busy}
              onPress={() => void approve()}
              style={[styles.approveButton, busy && { opacity: 0.6 }]}
            >
              <Text style={styles.approveButtonText}>{busy ? "Updating..." : "Approve"}</Text>
            </TouchableOpacity>
          </>
        ) : null}
      </View>

      <WebModal
        visible={rejectOpen}
        title="Provide Rejection Reason"
        subtitle={leave.user?.name || "Leave request"}
        icon="close"
        onClose={() => setRejectOpen(false)}
        footer={
          <View style={styles.modalFooter}>
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => setRejectOpen(false)}
              style={styles.cancelRejectButton}
            >
              <Text style={styles.cancelRejectText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.75}
              disabled={busy}
              onPress={() => void submitRejection()}
              style={[styles.confirmRejectButton, busy && { opacity: 0.6 }]}
            >
              <Text style={styles.confirmRejectText}>
                {busy ? "Rejecting..." : "Confirm Rejection"}
              </Text>
            </TouchableOpacity>
          </View>
        }
      >
        {rejectError ? <ErrorNotice message={rejectError} /> : null}
        <WebTextField
          label="Reason"
          value={reason}
          onChangeText={(value) => {
            setReason(value);
            setRejectError(null);
          }}
          placeholder="Why is this leave being rejected?"
          multiline
        />
      </WebModal>
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    padding: 16,
  },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8, marginTop: 16 },
  closeButton: { flex: 1, minWidth: 90, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(188,202,196,0.7)", borderRadius: 999, paddingVertical: 11, paddingHorizontal: 16, backgroundColor: "#fff" },
  closeButtonText: { fontSize: 13, fontWeight: "700", color: UI.muted },
  rejectButton: { flex: 1, minWidth: 90, alignItems: "center", justifyContent: "center", backgroundColor: "#e11d48", borderRadius: 999, paddingVertical: 11, paddingHorizontal: 16 },
  rejectButtonText: { fontSize: 13, fontWeight: "700", color: "#fff" },
  approveButton: { flex: 1, minWidth: 90, alignItems: "center", justifyContent: "center", backgroundColor: "#059669", borderRadius: 999, paddingVertical: 11, paddingHorizontal: 16 },
  approveButtonText: { fontSize: 13, fontWeight: "700", color: "#fff" },
  modalFooter: { flexDirection: "row", gap: 10 },
  cancelRejectButton: { flex: 1, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 999, paddingVertical: 11 },
  cancelRejectText: { fontSize: 13, fontWeight: "700", color: UI.muted },
  confirmRejectButton: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#e11d48", borderRadius: 999, paddingVertical: 11 },
  confirmRejectText: { fontSize: 13, fontWeight: "700", color: "#fff" },
});
