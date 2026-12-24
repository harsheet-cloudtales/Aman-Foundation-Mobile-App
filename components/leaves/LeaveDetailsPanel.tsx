import { formatStoredDates } from "@/components/leaves/leaveUtils";
import { Badge, UI, statusTone } from "@/components/ui/kit";
import { formatDate } from "@/lib/format";
import { POLICY_FLAGS, getPolicyFlagLabel } from "@/lib/leavePolicy";
import { formatRoleLabel } from "@/lib/roles";
import type { Leave } from "@/lib/services/leaves";
import React, { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <View style={{ marginTop: 4 }}>{children}</View>
    </View>
  );
}

/** Web-parity body of the Leave Details modal. */
export function LeaveDetailsPanel({ leave }: { leave: Leave }) {
  const flags = useMemo(
    () =>
      (leave.policyFlags || []).filter(
        (flag) => flag !== POLICY_FLAGS.MEDICAL_CERTIFICATE_REQUIRED,
      ),
    [leave.policyFlags],
  );

  const hasBadges = Boolean(
    leave.compOffWorkedDate ||
      leave.holidayName ||
      leave.medicalCertificateRequired ||
      flags.length > 0,
  );

  return (
    <View style={{ gap: 16 }}>
      <View style={styles.statusRow}>
        <Badge label={leave.status} tone={statusTone(leave.status)} />
        <Text style={styles.durationText}>
          {leave.days
            ? `${leave.days} day${Number(leave.days) === 1 ? "" : "s"}`
            : "Duration not recorded"}
        </Text>
      </View>

      <View style={styles.grid}>
        <View style={styles.gridItem}>
          <DetailRow label="Applicant">
            <Text style={styles.valueText}>{leave.user?.name || "—"}</Text>
          </DetailRow>
        </View>
        <View style={styles.gridItem}>
          <DetailRow label="Role">
            <Text style={styles.valueText}>{formatRoleLabel(leave.user?.role)}</Text>
          </DetailRow>
        </View>
        <View style={styles.gridItem}>
          <DetailRow label="Leave Type">
            <Text style={styles.valueText}>{leave.type || "—"}</Text>
          </DetailRow>
        </View>
        <View style={styles.gridItem}>
          <DetailRow label="Dates">
            <Text style={styles.valueText}>{formatStoredDates(leave.dates) || "—"}</Text>
          </DetailRow>
        </View>
        <View style={styles.gridItem}>
          <DetailRow label="Submitted">
            <Text style={styles.valueText}>{formatDate(leave.createdAt)}</Text>
          </DetailRow>
        </View>
      </View>

      {hasBadges ? (
        <View style={styles.badgeWrap}>
          {leave.compOffWorkedDate ? (
            <View style={[styles.metaBadge, { backgroundColor: "#fffbeb", borderColor: "#fde68a" }]}>
              <Text style={[styles.metaBadgeText, { color: "#b45309" }]}>
                Comp-off worked: {formatStoredDates(leave.compOffWorkedDate)}
              </Text>
            </View>
          ) : null}
          {leave.holidayName ? (
            <View style={[styles.metaBadge, { backgroundColor: "#f0f9ff", borderColor: "#bae6fd" }]}>
              <Text style={[styles.metaBadgeText, { color: "#0369a1" }]}>
                Holiday: {leave.holidayName}
              </Text>
            </View>
          ) : null}
          {leave.medicalCertificateRequired ? (
            <View style={[styles.metaBadge, { backgroundColor: "#fff1f2", borderColor: "#fecdd3" }]}>
              <Text style={[styles.metaBadgeText, { color: "#be123c" }]}>
                Medical certificate required at office
              </Text>
            </View>
          ) : null}
          {flags.map((flag) => (
            <View key={flag} style={[styles.metaBadge, { backgroundColor: "#fffbeb", borderColor: "#fde68a" }]}>
              <Text style={[styles.metaBadgeText, { color: "#b45309" }]}>
                {getPolicyFlagLabel(flag)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <DetailRow label="Reason">
        <Text style={styles.reasonText}>{leave.reason || "No reason provided."}</Text>
      </DetailRow>

      {leave.status === "REJECTED" && leave.rejectionReason ? (
        <DetailRow label="Rejection Reason">
          <View style={styles.rejectBox}>
            <Text style={styles.rejectText}>{leave.rejectionReason}</Text>
          </View>
        </DetailRow>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  statusRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 9 },
  durationText: {
    fontSize: 11,
    fontWeight: "700",
    color: UI.muted,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 14, columnGap: 16 },
  gridItem: { flexGrow: 1, flexBasis: "46%", minWidth: 135 },
  detailRow: { minWidth: 0 },
  detailLabel: {
    fontSize: 10.5,
    fontWeight: "800",
    color: UI.muted,
    textTransform: "uppercase",
    letterSpacing: 0.7,
  },
  valueText: { fontSize: 13.5, lineHeight: 19, color: UI.text },
  badgeWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  metaBadge: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 4 },
  metaBadgeText: { fontSize: 10.5, fontWeight: "700" },
  reasonText: { fontSize: 13.5, lineHeight: 20, color: UI.text },
  rejectBox: {
    backgroundColor: "#fff1f2",
    borderWidth: 1,
    borderColor: "#fecdd3",
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  rejectText: { fontSize: 13.5, lineHeight: 20, color: "#be123c" },
});
