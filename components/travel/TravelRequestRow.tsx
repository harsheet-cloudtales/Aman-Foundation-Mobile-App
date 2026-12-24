import { TravelActionButton } from "@/components/travel/TravelActionButton";
import { TravelExpenseReport } from "@/components/travel/TravelExpenseReport";
import { TravelStatusBadge } from "@/components/travel/TravelStatusBadge";
import { formatDate, formatInrCurrency } from "@/lib/format";
import type { TravelRequest } from "@/lib/services/travel";
import { MaterialIcons } from "@expo/vector-icons";
import React from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

type BusyAction = "APPROVED" | "COMPLETED" | "DELETE" | null;

interface Props {
  request: TravelRequest;
  variant: "mine" | "manage";
  canWrite?: boolean;
  canReview?: boolean;
  canDelete?: boolean;
  busyAction?: BusyAction;
  onApprove?: () => void;
  onReject?: () => void;
  onRevert?: () => void;
  onComplete?: () => void;
  onDelete?: () => void;
  onResubmit?: () => void;
  onExpense?: () => void;
}

/**
 * Mobile-first request card. All web actions/details are kept, but laid out
 * vertically so nothing is squeezed into a desktop-style row on a phone.
 */
export function TravelRequestRow({
  request,
  variant,
  canWrite = false,
  canReview = false,
  canDelete = false,
  busyAction = null,
  onApprove,
  onReject,
  onRevert,
  onComplete,
  onDelete,
  onResubmit,
  onExpense,
}: Props) {
  const isMine = variant === "mine";
  const status = String(request.status || "").toUpperCase();
  const pending = status === "PENDING";
  const approved = status === "APPROVED";
  const reverted = status === "REVERTED";
  const rejected = status === "REJECTED";
  const completed = status === "COMPLETED";
  const expenses = request.expenses || [];

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.destination}>{request.destination}</Text>
          <Text style={styles.purpose}>{request.purpose}</Text>
        </View>
        <TravelStatusBadge status={request.status} />
      </View>

      {!isMine ? (
        <View style={styles.requesterRow}>
          <MaterialIcons name="person-outline" size={14} color="#64748b" />
          <Text style={styles.requesterText}>
            Requested by{" "}
            <Text style={styles.requesterName}>{request.user?.name || "—"}</Text>
            {request.user?.department ? ` • ${request.user.department}` : ""}
          </Text>
        </View>
      ) : null}

      <View style={styles.infoStrip}>
        <View style={styles.infoCol}>
          <Text style={styles.infoLabel}>TRAVEL DATES</Text>
          <Text style={styles.infoValue}>
            {formatDate(request.startDate)} - {formatDate(request.endDate)}
          </Text>
        </View>
        <View style={styles.infoColRight}>
          <Text style={styles.infoLabel}>{isMine ? "ESTIMATED" : "EST."}</Text>
          <Text style={styles.infoValue}>
            {formatInrCurrency(request.expectedExpenses, "N/A")}
          </Text>
        </View>
      </View>

      {isMine && reverted && request.revertReason ? (
        <View style={styles.revertBox}>
          <Text style={styles.revertHeading}>CHANGES REQUESTED</Text>
          <Text style={styles.revertText}>{request.revertReason}</Text>
          {request.reverter ? (
            <Text style={styles.revertMeta}>
              Requested by {request.reverter.name}
              {request.revertedAt ? ` on ${formatDate(request.revertedAt)}` : ""}
            </Text>
          ) : null}
          {canWrite ? (
            <TravelActionButton
              title="Fix & Resubmit"
              variant="warningDark"
              onPress={() => onResubmit?.()}
              style={styles.fullButton}
            />
          ) : null}
        </View>
      ) : null}

      {!isMine && reverted && request.revertReason ? (
        <View style={styles.revertBox}>
          <Text style={styles.revertHeading}>SENT BACK FOR CHANGES</Text>
          <Text style={styles.revertText}>{request.revertReason}</Text>
          {request.reverter ? (
            <Text style={styles.revertMeta}>
              By {request.reverter.name} on {formatDate(request.revertedAt)}
            </Text>
          ) : null}
        </View>
      ) : null}

      {rejected && request.rejectionReason ? (
        <View style={styles.rejectBox}>
          <Text style={styles.rejectHeading}>REJECTION REASON</Text>
          <Text style={styles.rejectText}>{request.rejectionReason}</Text>
          {!isMine && request.approver ? (
            <Text style={styles.rejectMeta}>
              Rejected by {request.approver.name} on {formatDate(request.approvedAt)}
            </Text>
          ) : null}
        </View>
      ) : null}

      {!isMine && pending && canReview ? (
        <View style={styles.actionsSection}>
          <TravelActionButton
            title="Revert for Changes"
            variant="warning"
            onPress={() => onRevert?.()}
            style={styles.fullButton}
          />
          <View style={styles.actionRow}>
            <TravelActionButton
              title="Reject"
              variant="danger"
              onPress={() => onReject?.()}
              style={styles.halfButton}
            />
            <TravelActionButton
              title="Approve"
              variant="success"
              loading={busyAction === "APPROVED"}
              disabled={busyAction === "APPROVED"}
              onPress={() => onApprove?.()}
              style={styles.halfButton}
            />
          </View>
        </View>
      ) : null}

      {approved ? (
        <View style={styles.approvedSection}>
          <View style={styles.approvedLine}>
            <MaterialIcons name="check-circle-outline" size={16} color="#059669" />
            <Text style={styles.approvedText}>
              Approved by {request.approver?.name || "Manager"} on{" "}
              {formatDate(request.approvedAt)}
            </Text>
          </View>

          {isMine && canWrite ? (
            <TravelActionButton
              title="Submit Actual Expenses"
              variant="info"
              onPress={() => onExpense?.()}
              style={styles.fullButton}
            />
          ) : null}

          {!isMine && canReview ? (
            <View style={styles.actionsStack}>
              <TravelActionButton
                title="Revert for Changes"
                variant="warning"
                onPress={() => onRevert?.()}
                style={styles.fullButton}
              />
              <TravelActionButton
                title="Mark as Completed"
                variant="info"
                loading={busyAction === "COMPLETED"}
                disabled={busyAction === "COMPLETED"}
                onPress={() => onComplete?.()}
                style={styles.fullButton}
              />
            </View>
          ) : null}
        </View>
      ) : null}

      {completed && expenses.length > 0 ? (
        <TravelExpenseReport request={request} variant={variant} />
      ) : null}

      {!isMine && canDelete ? (
        <View style={styles.deleteRow}>
          <TouchableOpacity
            activeOpacity={0.75}
            disabled={busyAction === "DELETE"}
            onPress={onDelete}
            style={styles.deleteButton}
          >
            {busyAction === "DELETE" ? (
              <ActivityIndicator size="small" color="#e11d48" />
            ) : (
              <MaterialIcons name="delete-outline" size={16} color="#e11d48" />
            )}
            <Text style={styles.deleteButtonText}>Delete</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#e7ecef",
    padding: 16,
    marginBottom: 12,
    shadowColor: "#0f172a",
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  headerText: { flex: 1, minWidth: 0 },
  destination: { fontSize: 18, lineHeight: 24, fontWeight: "800", color: "#191c1d" },
  purpose: { fontSize: 13.5, lineHeight: 20, color: "#3d4945", marginTop: 4 },
  requesterRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    marginTop: 10,
  },
  requesterText: { flex: 1, fontSize: 12, lineHeight: 17, color: "#64748b" },
  requesterName: { fontWeight: "700", color: "#191c1d" },
  infoStrip: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: "#f6f8f8",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 12,
  },
  infoCol: { flexGrow: 1, flexBasis: 160, minWidth: 0 },
  infoColRight: { flexBasis: 95, marginLeft: "auto", alignItems: "flex-end" },
  infoLabel: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: "800",
    color: "#64748b",
    letterSpacing: 0.5,
    marginBottom: 3,
  },
  infoValue: { fontSize: 12.5, lineHeight: 17, fontWeight: "700", color: "#191c1d" },
  revertBox: {
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "#fde68a",
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
  },
  revertHeading: {
    fontSize: 11,
    fontWeight: "800",
    color: "#b45309",
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  revertText: { fontSize: 13, lineHeight: 19, color: "#78350f" },
  revertMeta: { fontSize: 11.5, lineHeight: 16, color: "#b45309", marginTop: 5 },
  rejectBox: {
    backgroundColor: "#fff1f2",
    borderWidth: 1,
    borderColor: "#fecdd3",
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
  },
  rejectHeading: {
    fontSize: 11,
    fontWeight: "800",
    color: "#be123c",
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  rejectText: { fontSize: 13, lineHeight: 19, color: "#9f1239" },
  rejectMeta: { fontSize: 11.5, lineHeight: 16, color: "#e11d48", marginTop: 5 },
  actionsSection: { gap: 8, marginTop: 12 },
  actionsStack: { gap: 8 },
  actionRow: { flexDirection: "row", gap: 8 },
  fullButton: { alignSelf: "stretch", minHeight: 44 },
  halfButton: { flex: 1, minHeight: 44 },
  approvedSection: { marginTop: 12, gap: 10 },
  approvedLine: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  approvedText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: "700",
    color: "#059669",
  },
  deleteRow: { alignItems: "flex-end", marginTop: 12 },
  deleteButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#fff1f2",
    borderWidth: 1,
    borderColor: "#fecdd3",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 40,
  },
  deleteButtonText: { fontSize: 12, fontWeight: "700", color: "#e11d48" },
});
