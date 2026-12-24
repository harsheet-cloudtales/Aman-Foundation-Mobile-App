import { UI } from "@/components/ui/kit";
import { formatCurrency, formatDate } from "@/lib/format";
import {
  formatReimbursementRole,
  type Reimbursement,
  type ReimbursementItem,
} from "@/lib/services/reimbursements";
import { MaterialIcons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import ReceiptPreview from "./ReceiptPreview";
import ReimbursementStatusBadge from "./ReimbursementStatusBadge";

function receiptFilesFor(item: ReimbursementItem): string[] {
  return Array.isArray(item.receiptFiles)
    ? item.receiptFiles.filter(
        (value): value is string => typeof value === "string" && Boolean(value),
      )
    : [];
}

function MilestoneCard({
  label,
  title,
  meta,
  tone,
}: {
  label: string;
  title: string;
  meta?: string;
  tone?: "muted" | "success";
}) {
  return (
    <View style={styles.milestone}>
      <Text style={styles.milestoneLabel}>{label}</Text>
      <Text
        style={[
          styles.milestoneTitle,
          tone === "muted" && { color: UI.muted },
          tone === "success" && { color: "#047857" },
        ]}
      >
        {title}
      </Text>
      {meta ? <Text style={styles.milestoneMeta}>{meta}</Text> : null}
    </View>
  );
}

export default function ReimbursementSummary({
  reimbursement,
}: {
  reimbursement: Reimbursement;
}) {
  const items = reimbursement.items || [];
  const totalClaimed = Number(
    reimbursement.totalClaimed ??
      items.reduce((sum, item) => sum + Number(item.amount || 0), 0),
  );
  const totalApproved =
    reimbursement.totalApproved !== null &&
    reimbursement.totalApproved !== undefined
      ? Number(reimbursement.totalApproved)
      : null;
  const totalReimbursed =
    reimbursement.totalReimbursed !== null &&
    reimbursement.totalReimbursed !== undefined
      ? Number(reimbursement.totalReimbursed)
      : null;
  const user = reimbursement.user;

  const verificationMeta = `${reimbursement.verifier?.name || "—"} · ${formatDate(reimbursement.verifiedAt)}`;
  const approvalMeta = `${reimbursement.approver?.name || "—"} · ${formatDate(reimbursement.approvedAt)}`;
  const paymentMeta = `${reimbursement.reimburser?.name || "—"} · ${formatDate(reimbursement.reimbursedAt)}`;

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={{ flex: 1, minWidth: 180 }}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>{reimbursement.title}</Text>
            <ReimbursementStatusBadge status={reimbursement.status} />
          </View>
          <Text style={styles.personLine}>
            {user?.name || "Staff member"}
            {user?.department ? ` · ${user.department}` : ""}
            {user?.role?.name
              ? ` · ${formatReimbursementRole(user.role)}`
              : ""}
          </Text>
        </View>
        <View style={styles.claimedBox}>
          <Text style={styles.eyebrow}>Total Claimed</Text>
          <Text style={styles.claimedValue}>{formatCurrency(totalClaimed)}</Text>
        </View>
      </View>

      {reimbursement.purpose ? (
        <View>
          <Text style={styles.eyebrow}>Purpose</Text>
          <Text style={styles.bodyText}>{reimbursement.purpose}</Text>
        </View>
      ) : null}

      <View style={styles.milestoneGrid}>
        <MilestoneCard
          label="Submitted"
          title={formatDate(reimbursement.createdAt)}
          meta={user?.name || "—"}
        />
        <MilestoneCard
          label="Verified"
          title={
            reimbursement.verifiedAt
              ? reimbursement.status === "VERIFIED" && totalApproved !== null
                ? formatCurrency(totalApproved)
                : "Verified"
              : reimbursement.status === "REJECTED"
                ? "—"
                : "Awaiting verification"
          }
          meta={reimbursement.verifiedAt ? verificationMeta : undefined}
          tone={reimbursement.verifiedAt ? undefined : "muted"}
        />
        <MilestoneCard
          label="Approved"
          title={
            reimbursement.approvedAt
              ? totalApproved !== null
                ? formatCurrency(totalApproved)
                : "Approved"
              : reimbursement.status === "REJECTED"
                ? "—"
                : reimbursement.status === "VERIFIED"
                  ? "Awaiting Executive Director approval"
                  : "Pending review"
          }
          meta={reimbursement.approvedAt ? approvalMeta : undefined}
          tone={reimbursement.approvedAt ? undefined : "muted"}
        />
        <MilestoneCard
          label="Payment"
          title={
            reimbursement.reimbursedAt
              ? totalReimbursed !== null
                ? formatCurrency(totalReimbursed)
                : "Paid"
              : "Not reimbursed yet"
          }
          meta={reimbursement.reimbursedAt ? paymentMeta : undefined}
          tone={reimbursement.reimbursedAt ? "success" : "muted"}
        />
      </View>

      {reimbursement.verificationNotes ? (
        <View style={[styles.banner, styles.violetBanner]}>
          <Text style={[styles.bannerLabel, { color: "#6d28d9" }]}>
            Verification Notes
          </Text>
          <Text style={[styles.bannerText, { color: "#4c1d95" }]}>
            {reimbursement.verificationNotes}
          </Text>
        </View>
      ) : null}

      {reimbursement.status === "REJECTED" && reimbursement.rejectionReason ? (
        <View style={[styles.banner, styles.roseBanner]}>
          <Text style={[styles.bannerLabel, { color: "#be123c" }]}>
            Rejection Reason
          </Text>
          <Text style={[styles.bannerText, { color: "#881337" }]}>
            {reimbursement.rejectionReason}
          </Text>
        </View>
      ) : null}

      {reimbursement.status === "REIMBURSED" ? (
        <View style={[styles.banner, styles.greenBanner]}>
          <View style={styles.paymentGrid}>
            <View style={styles.paymentCol}>
              <Text style={[styles.bannerLabel, { color: "#047857" }]}>
                Payment Mode
              </Text>
              <Text style={[styles.bannerText, { color: "#064e3b" }]}>
                {reimbursement.paymentMode || "—"}
              </Text>
            </View>
            <View style={styles.paymentCol}>
              <Text style={[styles.bannerLabel, { color: "#047857" }]}>
                Payment Reference
              </Text>
              <Text style={[styles.bannerText, { color: "#064e3b" }]}>
                {reimbursement.paymentReference || "—"}
              </Text>
            </View>
            {reimbursement.paymentNotes ? (
              <View style={{ width: "100%" }}>
                <Text style={[styles.bannerLabel, { color: "#047857" }]}>
                  Payment Notes
                </Text>
                <Text style={[styles.bannerText, { color: "#064e3b" }]}>
                  {reimbursement.paymentNotes}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      ) : null}

      <View>
        <View style={styles.sectionRow}>
          <Text style={styles.eyebrow}>Expense Lines</Text>
          <Text style={styles.countText}>
            {items.length} item{items.length === 1 ? "" : "s"}
          </Text>
        </View>

        {items.length === 0 ? (
          <Text style={styles.mutedText}>No expense lines recorded.</Text>
        ) : (
          items.map((item, index) => {
            const receipts = receiptFilesFor(item);
            return (
              <View key={item.id || index} style={styles.itemCard}>
                <View style={styles.itemTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>{item.description}</Text>
                    <Text style={styles.itemCategory}>{item.category}</Text>
                  </View>
                  <Text style={styles.itemDate}>
                    {formatDate(item.expenseDate)}
                  </Text>
                </View>

                <View style={styles.itemAmounts}>
                  <View style={styles.amountCol}>
                    <Text style={styles.amountLabel}>Claimed</Text>
                    <Text style={styles.amountValue}>
                      {formatCurrency(item.amount)}
                    </Text>
                  </View>
                  <View style={styles.amountCol}>
                    <Text style={styles.amountLabel}>
                      Verified / Approved
                    </Text>
                    <Text style={styles.amountValue}>
                      {item.approvedAmount !== null &&
                      item.approvedAmount !== undefined
                        ? formatCurrency(item.approvedAmount)
                        : "—"}
                    </Text>
                  </View>
                </View>

                {receipts.length > 0 ? (
                  <View style={styles.receiptsRow}>
                    <MaterialIcons
                      name="attach-file"
                      size={14}
                      color={UI.muted}
                    />
                    {receipts.map((file, receiptIndex) => (
                      <ReceiptPreview
                        key={`${file}-${receiptIndex}`}
                        file={file}
                        label={`Receipt ${receiptIndex + 1}`}
                      />
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })
        )}

        <View style={styles.totalGrid}>
          <View style={styles.totalCard}>
            <Text style={styles.eyebrow}>Total Claimed</Text>
            <Text style={styles.totalValue}>{formatCurrency(totalClaimed)}</Text>
          </View>
          <View style={styles.totalCard}>
            <Text style={styles.eyebrow}>Total Verified / Approved</Text>
            <Text style={styles.totalValue}>
              {totalApproved !== null ? formatCurrency(totalApproved) : "—"}
            </Text>
          </View>
        </View>
      </View>

      {reimbursement.bankName ||
      reimbursement.bankAccountNo ||
      reimbursement.bankIfsc ||
      reimbursement.notes ? (
        <View style={styles.bankCard}>
          {reimbursement.bankName ? (
            <View style={styles.bankField}>
              <Text style={styles.eyebrow}>Bank</Text>
              <Text style={styles.bankValue}>{reimbursement.bankName}</Text>
            </View>
          ) : null}
          {reimbursement.bankAccountNo ? (
            <View style={styles.bankField}>
              <Text style={styles.eyebrow}>Account Number</Text>
              <Text style={[styles.bankValue, { fontVariant: ["tabular-nums"] }]}>
                {reimbursement.bankAccountNo}
              </Text>
            </View>
          ) : null}
          {reimbursement.bankIfsc ? (
            <View style={styles.bankField}>
              <Text style={styles.eyebrow}>IFSC</Text>
              <Text style={[styles.bankValue, { letterSpacing: 0.5 }]}>
                {reimbursement.bankIfsc}
              </Text>
            </View>
          ) : null}
          {reimbursement.notes ? (
            <View style={{ width: "100%" }}>
              <Text style={styles.eyebrow}>Notes</Text>
              <Text style={styles.bankValue}>{reimbursement.notes}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 16 },
  header: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  titleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
    color: UI.text,
    flexShrink: 1,
  },
  personLine: {
    fontSize: 13,
    color: UI.muted,
    marginTop: 5,
    lineHeight: 18,
  },
  claimedBox: { alignItems: "flex-start" },
  claimedValue: { fontSize: 23, fontWeight: "800", color: UI.text, marginTop: 2 },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: "800",
    color: UI.muted,
    letterSpacing: 0.7,
    textTransform: "uppercase",
  },
  bodyText: { fontSize: 14, color: UI.text, marginTop: 4, lineHeight: 20 },
  mutedText: { fontSize: 13, color: UI.muted, marginTop: 4, lineHeight: 19 },
  milestoneGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 10,
  },
  milestone: {
    width: "48.3%",
    minHeight: 96,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    backgroundColor: "#f8fafc",
    borderRadius: 11,
    padding: 11,
  },
  milestoneLabel: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: UI.muted,
  },
  milestoneTitle: {
    fontSize: 12.5,
    fontWeight: "700",
    color: UI.text,
    marginTop: 5,
    lineHeight: 17,
  },
  milestoneMeta: {
    fontSize: 10.5,
    color: UI.muted,
    marginTop: 4,
    lineHeight: 14,
  },
  banner: {
    borderWidth: 1,
    borderRadius: 11,
    padding: 12,
  },
  violetBanner: { backgroundColor: "#f5f3ff", borderColor: "#ddd6fe" },
  roseBanner: { backgroundColor: "#fff1f2", borderColor: "#fecdd3" },
  greenBanner: { backgroundColor: "#ecfdf5", borderColor: "#a7f3d0" },
  bannerLabel: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  bannerText: { fontSize: 13, marginTop: 4, lineHeight: 18 },
  paymentGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  paymentCol: { minWidth: 130, flex: 1 },
  sectionRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  countText: { fontSize: 11, color: UI.muted },
  itemCard: {
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 11,
    padding: 12,
    marginBottom: 9,
    backgroundColor: "#fff",
  },
  itemTop: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  itemTitle: { fontSize: 13.5, fontWeight: "700", color: UI.text, lineHeight: 19 },
  itemCategory: { fontSize: 11.5, color: UI.muted, marginTop: 3 },
  itemDate: { fontSize: 11.5, color: UI.muted, fontWeight: "600" },
  itemAmounts: {
    flexDirection: "row",
    gap: 12,
    marginTop: 11,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#f1f5f9",
  },
  amountCol: { flex: 1 },
  amountLabel: {
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: UI.muted,
  },
  amountValue: { fontSize: 13, fontWeight: "800", color: UI.text, marginTop: 3 },
  receiptsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    marginTop: 11,
  },
  totalGrid: { flexDirection: "row", gap: 10, marginTop: 4 },
  totalCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    backgroundColor: "#f8fafc",
    borderRadius: 10,
    padding: 11,
  },
  totalValue: { fontSize: 15, fontWeight: "800", color: UI.text, marginTop: 4 },
  bankCard: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    backgroundColor: "#f8fafc",
    borderRadius: 11,
    padding: 13,
  },
  bankField: { minWidth: 120, flexGrow: 1 },
  bankValue: { fontSize: 12.5, fontWeight: "600", color: UI.text, marginTop: 4, lineHeight: 18 },
});
