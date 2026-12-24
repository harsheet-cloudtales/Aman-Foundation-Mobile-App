import { ErrorNotice, TextField, UI } from "@/components/ui/kit";
import { WebDateField } from "@/components/ui/FormFields";
import { errorMessage, formatCurrency, todayInput } from "@/lib/format";
import {
  canApproveClaim,
  canReimburseClaim,
  canVerifyClaim,
  canRejectClaim,
  isFutureIsoDate,
  type ReimbursementAccess,
} from "@/lib/reimbursements/rules";
import {
  PAYMENT_MODES,
  reimbursementsApi,
  type Reimbursement,
} from "@/lib/services/reimbursements";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

type ActionMode = "verify" | "approve" | "reject" | "reimburse" | null;

function PillButton({
  title,
  onPress,
  palette = "primary",
  loading,
  disabled,
  style,
}: {
  title: string;
  onPress: () => void;
  palette?: "primary" | "violet" | "success" | "danger" | "outline" | "outlineDanger";
  loading?: boolean;
  disabled?: boolean;
  style?: object;
}) {
  const colors = {
    primary: { bg: UI.primary, fg: "#fff", border: UI.primary },
    violet: { bg: "#7c3aed", fg: "#fff", border: "#7c3aed" },
    success: { bg: "#059669", fg: "#fff", border: "#059669" },
    danger: { bg: "#e11d48", fg: "#fff", border: "#e11d48" },
    outline: { bg: "#fff", fg: UI.text, border: "#cbd5e1" },
    outlineDanger: { bg: "#fff", fg: "#be123c", border: "#fecdd3" },
  }[palette];

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.pill,
        {
          backgroundColor: colors.bg,
          borderColor: colors.border,
          opacity: disabled || loading ? 0.5 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.fg} />
      ) : (
        <Text style={[styles.pillText, { color: colors.fg }]}>{title}</Text>
      )}
    </TouchableOpacity>
  );
}

export default function ReimbursementReviewPanel({
  claim,
  access,
  onUpdated,
}: {
  claim: Reimbursement;
  access: ReimbursementAccess;
  onUpdated: (claim: Reimbursement, message: string) => void;
}) {
  const [mode, setMode] = useState<ActionMode>(null);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [verificationNotes, setVerificationNotes] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [payment, setPayment] = useState({
    reimbursedAmount: "",
    paymentMode: "Bank Transfer",
    reimbursedAt: todayInput(),
    paymentReference: "",
    paymentNotes: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canVerify = canVerifyClaim(access, claim);
  const canApprove = canApproveClaim(access, claim);
  const canReject = canRejectClaim(access, claim);
  const canReimburse = canReimburseClaim(access, claim);

  const lineTotal = useMemo(
    () =>
      (claim.items || []).reduce(
        (sum, item) => sum + (Number.parseFloat(amounts[item.id]) || 0),
        0,
      ),
    [claim.items, amounts],
  );

  const openMode = (next: Exclude<ActionMode, null>) => {
    setError(null);
    setMode(next);
    if (next === "verify") {
      setAmounts(
        Object.fromEntries(
          (claim.items || []).map((item) => [item.id, String(item.amount)]),
        ),
      );
      setVerificationNotes("");
    } else if (next === "approve") {
      setAmounts(
        Object.fromEntries(
          (claim.items || []).map((item) => [
            item.id,
            String(item.approvedAmount ?? item.amount),
          ]),
        ),
      );
    } else if (next === "reject") {
      setRejectionReason("");
    } else if (next === "reimburse") {
      setPayment({
        reimbursedAmount: String(
          claim.totalApproved ?? claim.totalClaimed ?? "",
        ),
        paymentMode: "Bank Transfer",
        reimbursedAt: todayInput(),
        paymentReference: "",
        paymentNotes: "",
      });
    }
  };

  const collectLineAmounts = () => {
    const items = [];
    for (const item of claim.items || []) {
      const amount = Number.parseFloat(amounts[item.id]);
      if (!Number.isFinite(amount) || amount < 0) {
        setError(`Enter a valid amount for "${item.description}".`);
        return null;
      }
      if (amount > Number(item.amount)) {
        setError(
          `Amount for "${item.description}" cannot exceed the claimed amount.`,
        );
        return null;
      }
      items.push({ id: item.id, approvedAmount: amount });
    }
    if (items.reduce((sum, item) => sum + item.approvedAmount, 0) <= 0) {
      setError("The total amount must be greater than zero.");
      return null;
    }
    return items;
  };

  const runAction = async () => {
    if (!mode || submitting) return;
    setError(null);

    let payload: Record<string, unknown>;
    let successMessage: string;

    if (mode === "verify") {
      const items = collectLineAmounts();
      if (!items) return;
      payload = { action: "VERIFY", items, verificationNotes };
      successMessage = "Claim verified and sent to the Executive Director.";
    } else if (mode === "approve") {
      const items = collectLineAmounts();
      if (!items) return;
      payload = { action: "APPROVE", items };
      successMessage = "Reimbursement claim approved.";
    } else if (mode === "reject") {
      if (!rejectionReason.trim()) {
        setError("Enter a reason for rejecting this claim.");
        return;
      }
      payload = { action: "REJECT", rejectionReason: rejectionReason.trim() };
      successMessage = "Reimbursement claim rejected.";
    } else {
      const amount = Number.parseFloat(payment.reimbursedAmount);
      const maximum = Number(claim.totalApproved ?? claim.totalClaimed);
      if (!Number.isFinite(amount) || amount <= 0 || amount > maximum) {
        setError(
          `Enter an amount between ₹1 and ${formatCurrency(maximum)}.`,
        );
        return;
      }
      if (!PAYMENT_MODES.includes(payment.paymentMode)) {
        setError("Select a valid payment mode.");
        return;
      }
      if (payment.paymentMode !== "Cash" && !payment.paymentReference.trim()) {
        setError("Enter a payment reference for non-cash payments.");
        return;
      }
      if (!payment.reimbursedAt) {
        setError("Select the payment date.");
        return;
      }
      if (isFutureIsoDate(payment.reimbursedAt)) {
        setError("Payment date cannot be in the future.");
        return;
      }
      payload = {
        action: "REIMBURSE",
        reimbursedAmount: amount,
        paymentMode: payment.paymentMode,
        reimbursedAt: payment.reimbursedAt,
        paymentReference: payment.paymentReference.trim(),
        paymentNotes: payment.paymentNotes.trim(),
      };
      successMessage = "Claim marked as reimbursed.";
    }

    setSubmitting(true);
    try {
      const response = await reimbursementsApi.action(claim.id, payload);
      setMode(null);
      onUpdated(response.data, successMessage);
    } catch (err) {
      setError(errorMessage(err, "Action failed."));
    } finally {
      setSubmitting(false);
    }
  };

  if (!canVerify && !canApprove && !canReject && !canReimburse) return null;

  return (
    <View style={styles.root}>
      {error ? <ErrorNotice message={error} /> : null}

      {!mode ? (
        <View style={styles.actionRow}>
          {canReject ? (
            <PillButton
              title="Reject"
              palette="outlineDanger"
              onPress={() => openMode("reject")}
            />
          ) : null}
          {canVerify ? (
            <PillButton
              title="Verify & Send to ED"
              palette="violet"
              onPress={() => openMode("verify")}
            />
          ) : null}
          {canApprove ? (
            <PillButton
              title="Approve"
              palette="success"
              onPress={() => openMode("approve")}
            />
          ) : null}
          {canReimburse ? (
            <PillButton
              title="Mark as Reimbursed"
              palette="primary"
              onPress={() => openMode("reimburse")}
            />
          ) : null}
        </View>
      ) : null}

      {(mode === "verify" || mode === "approve") && (
        <View style={styles.form}>
          <Text style={styles.formTitle}>
            {mode === "verify" ? "Verified Amounts" : "Approved Amounts"}
          </Text>
          <Text style={styles.help}>
            {mode === "verify"
              ? "Confirm each expense line before sending it to the Executive Director."
              : claim.status === "PENDING"
                ? "Enter the approved amount for each line. Approving directly skips the verification step."
                : "Verified amounts are prefilled. Adjust if needed — this becomes the final approved amount."}
          </Text>

          {(claim.items || []).map((item) => (
            <View key={item.id} style={styles.lineCard}>
              <Text style={styles.lineTitle}>{item.description}</Text>
              <Text style={styles.lineMeta}>
                {item.category} · claimed {formatCurrency(item.amount)}
              </Text>
              <TextField
                value={amounts[item.id] ?? ""}
                onChangeText={(value) =>
                  setAmounts((previous) => ({ ...previous, [item.id]: value }))
                }
                keyboardType="decimal-pad"
                placeholder="0"
                style={{ marginBottom: 0 }}
              />
            </View>
          ))}

          <View style={styles.totalBar}>
            <Text style={styles.totalLabel}>
              {mode === "verify" ? "Total Verified" : "Total Approved"}
            </Text>
            <Text
              style={[
                styles.totalValue,
                { color: mode === "verify" ? "#6d28d9" : "#047857" },
              ]}
            >
              {formatCurrency(lineTotal)}
            </Text>
          </View>

          {mode === "verify" ? (
            <TextField
              label="Verification Notes (optional)"
              value={verificationNotes}
              onChangeText={setVerificationNotes}
              multiline
              placeholder="Add context for the Executive Director..."
            />
          ) : null}

          <View style={styles.actionRow}>
            <PillButton
              title="Cancel"
              palette="outline"
              disabled={submitting}
              onPress={() => {
                setError(null);
                setMode(null);
              }}
              style={{ flex: 1 }}
            />
            <PillButton
              title={
                submitting
                  ? mode === "verify"
                    ? "Sending..."
                    : "Approving..."
                  : mode === "verify"
                    ? "Verify & Send to ED"
                    : "Confirm Approval"
              }
              palette={mode === "verify" ? "violet" : "success"}
              loading={submitting}
              onPress={() => void runAction()}
              style={{ flex: 1.4 }}
            />
          </View>
        </View>
      )}

      {mode === "reject" && (
        <View style={styles.form}>
          <Text style={styles.formTitle}>Rejection Reason</Text>
          <TextField
            value={rejectionReason}
            onChangeText={setRejectionReason}
            multiline
            placeholder="Explain why this claim is being rejected..."
          />
          <View style={styles.actionRow}>
            <PillButton
              title="Cancel"
              palette="outline"
              disabled={submitting}
              onPress={() => {
                setError(null);
                setMode(null);
              }}
              style={{ flex: 1 }}
            />
            <PillButton
              title={submitting ? "Rejecting..." : "Confirm Rejection"}
              palette="danger"
              loading={submitting}
              onPress={() => void runAction()}
              style={{ flex: 1.4 }}
            />
          </View>
        </View>
      )}

      {mode === "reimburse" && (
        <View style={styles.form}>
          <Text style={styles.formTitle}>Payment Details</Text>
          <TextField
            label="Reimbursed Amount (₹)"
            value={payment.reimbursedAmount}
            onChangeText={(value) =>
              setPayment((previous) => ({
                ...previous,
                reimbursedAmount: value,
              }))
            }
            keyboardType="decimal-pad"
            placeholder="0"
          />
          <WebDateField
            label="Payment Date"
            value={payment.reimbursedAt}
            onChange={(value) =>
              setPayment((previous) => ({ ...previous, reimbursedAt: value }))
            }
            max={todayInput()}
            placeholder="dd-mm-yyyy"
            compact
          />
          <View style={{ marginBottom: 12 }}>
            <Text style={styles.fieldLabel}>Payment Mode</Text>
            <View style={styles.modeRow}>
              {PAYMENT_MODES.map((mode) => {
                const active = payment.paymentMode === mode;
                return (
                  <TouchableOpacity
                    key={mode}
                    onPress={() =>
                      setPayment((previous) => ({
                        ...previous,
                        paymentMode: mode,
                      }))
                    }
                    style={[styles.modeChip, active && styles.modeChipActive]}
                  >
                    <Text
                      style={[
                        styles.modeChipText,
                        active && { color: "#fff" },
                      ]}
                    >
                      {mode}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
          <TextField
            label="Payment Reference"
            value={payment.paymentReference}
            onChangeText={(value) =>
              setPayment((previous) => ({
                ...previous,
                paymentReference: value,
              }))
            }
            placeholder={
              payment.paymentMode === "Cash"
                ? "Optional for cash"
                : "UPI / UTR / cheque number"
            }
          />
          <TextField
            label="Payment Notes"
            value={payment.paymentNotes}
            onChangeText={(value) =>
              setPayment((previous) => ({ ...previous, paymentNotes: value }))
            }
            multiline
            placeholder="Optional notes about this payment..."
          />
          <View style={styles.actionRow}>
            <PillButton
              title="Cancel"
              palette="outline"
              disabled={submitting}
              onPress={() => {
                setError(null);
                setMode(null);
              }}
              style={{ flex: 1 }}
            />
            <PillButton
              title={submitting ? "Saving..." : "Confirm Reimbursement"}
              palette="primary"
              loading={submitting}
              onPress={() => void runAction()}
              style={{ flex: 1.5 }}
            />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    paddingTop: 16,
  },
  actionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: 8,
  },
  pill: {
    minHeight: 40,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  pillText: {
    fontSize: 11.5,
    fontWeight: "800",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    textAlign: "center",
  },
  form: { gap: 10 },
  formTitle: { fontSize: 14, fontWeight: "800", color: UI.text },
  help: { fontSize: 12.5, color: UI.muted, lineHeight: 18 },
  lineCard: {
    borderWidth: 1,
    borderColor: "#e2e8f0",
    backgroundColor: "#f8fafc",
    borderRadius: 10,
    padding: 11,
    gap: 6,
  },
  lineTitle: { fontSize: 12.5, fontWeight: "700", color: UI.text },
  lineMeta: { fontSize: 11, color: UI.muted, marginBottom: 2 },
  totalBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#f8fafc",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  totalLabel: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: UI.muted,
  },
  totalValue: { fontSize: 17, fontWeight: "800" },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#334155",
    marginBottom: 6,
  },
  modeRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  modeChip: {
    borderWidth: 1,
    borderColor: "#dbe3ea",
    backgroundColor: "#fff",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  modeChipActive: { backgroundColor: UI.primary, borderColor: UI.primary },
  modeChipText: { fontSize: 12.5, fontWeight: "700", color: UI.text },
});
