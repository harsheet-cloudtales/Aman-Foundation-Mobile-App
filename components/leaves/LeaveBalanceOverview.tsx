import { formatDate } from "@/lib/format";
import { QUOTA_PERIODS } from "@/lib/leavePolicy";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

/**
 * Read-only leave balance cards, ported from the web app's
 * `components/leaves/LeaveBalanceOverview.jsx`.
 */
export function LeaveBalanceOverview({ summary }: { summary: any }) {
  const [quarterlyOpen, setQuarterlyOpen] = useState(false);
  const [balancesOpen, setBalancesOpen] = useState(false);

  if (!summary) return null;

  const leavesTaken = summary?.totals?.paidUsed ?? 0;
  const leavesRemaining = summary?.totals?.paidAvailable ?? 0;
  const pendingLeaves = summary?.totals?.paidPending ?? 0;
  const byQuarter = summary?.totals?.byQuarter || [];
  const availableCompOff = (summary?.compOff?.credits || []).filter(
    (credit: any) => credit.status === "Available",
  );
  const nextCompOffExpiry = availableCompOff
    .slice()
    .sort(
      (a: any, b: any) =>
        new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime(),
    )[0];
  const types = Object.values(summary.types || {}) as any[];

  return (
    <View style={{ gap: 20 }}>
      <View style={{ gap: 12 }}>
        <View style={styles.topCard}>
          <View style={{ minWidth: 0, flex: 1 }}>
            <Text style={styles.topLabel}>ANNUAL LEAVE TAKEN</Text>
            <Text style={styles.topValue}>{leavesTaken}</Text>
            {pendingLeaves > 0 ? (
              <Text style={styles.pendingNote}>
                {pendingLeaves} day(s) pending approval
              </Text>
            ) : null}
          </View>
          <View style={[styles.topIcon, { backgroundColor: "#f0fdfa" }]}>
            <MaterialIcons name="event-available" size={20} color="#0d9488" />
          </View>
        </View>

        <View style={styles.topCard}>
          <View style={{ minWidth: 0, flex: 1 }}>
            <Text style={styles.topLabel}>ANNUAL LEAVE AVAILABLE</Text>
            <Text style={styles.topValue}>{leavesRemaining}</Text>
            <Text style={styles.topSub}>Balances reset on 1 January</Text>
          </View>
          <View style={[styles.topIcon, { backgroundColor: "#eef2ff" }]}>
            <MaterialIcons name="event-busy" size={20} color="#4f46e5" />
          </View>
        </View>

        <View style={styles.topCard}>
          <View style={{ minWidth: 0, flex: 1 }}>
            <Text style={styles.topLabel}>COMP OFF AVAILABLE</Text>
            <Text style={styles.topValue}>{summary?.compOff?.available ?? 0}</Text>
            {nextCompOffExpiry ? (
              <Text style={styles.topSub}>
                Expires {formatDate(nextCompOffExpiry.expiresAt)}
              </Text>
            ) : null}
          </View>
          <View style={[styles.topIcon, { backgroundColor: "#fffbeb" }]}>
            <MaterialIcons name="sync-alt" size={20} color="#d97706" />
          </View>
        </View>
      </View>

      {byQuarter.length > 0 ? (
        <View style={styles.card}>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => setQuarterlyOpen((open) => !open)}
            style={[styles.cardHeaderRow, !quarterlyOpen && { marginBottom: 0 }]}
            accessibilityRole="button"
            accessibilityLabel={quarterlyOpen ? "Hide quarterly overview" : "Show quarterly overview"}
          >
            <Text style={styles.cardTitle}>Quarterly Overview</Text>
            <View style={styles.headerRight}>
              <Text style={styles.yearLabel}>{summary.yearLabel}</Text>
              <MaterialIcons
                name={quarterlyOpen ? "expand-less" : "expand-more"}
                size={22}
                color="#3d4945"
              />
            </View>
          </TouchableOpacity>
          {quarterlyOpen ? (
            <>
              <View style={styles.quartersGrid}>
                {byQuarter.map((quarter: any) => (
                  <View key={quarter.quarter} style={styles.quarterBox}>
                    <View style={styles.quarterTopRow}>
                      <Text style={styles.quarterLabel}>{quarter.label}</Text>
                      <Text style={styles.quarterMonths}>{quarter.months}</Text>
                    </View>
                    <Text style={styles.quarterStat}>
                      <Text style={styles.statStrong}>{quarter.used}</Text> day(s) taken
                    </Text>
                    {quarter.pending > 0 ? (
                      <Text style={[styles.quarterStat, { color: "#b45309" }]}>
                        {quarter.pending} day(s) pending
                      </Text>
                    ) : null}
                    {quarter.cappedTypes > 0 ? (
                      <Text style={[styles.quarterStat, { marginTop: 4 }]}>
                        Quarterly caps apply to {quarter.cappedTypes} leave type
                        {quarter.cappedTypes === 1 ? "" : "s"}
                      </Text>
                    ) : null}
                  </View>
                ))}
              </View>
              <Text style={styles.noteText}>
                Quarterly figures count approved and pending leave that falls within each quarter.
              </Text>
            </>
          ) : null}
        </View>
      ) : null}

      <View style={styles.card}>
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => setBalancesOpen((open) => !open)}
          style={[styles.balanceHeaderRow, !balancesOpen && { marginBottom: 0 }]}
          accessibilityRole="button"
          accessibilityLabel={balancesOpen ? "Hide leave balances" : "Show leave balances"}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.cardTitle}>Leave Balance</Text>
            <Text style={[styles.noteText, { marginTop: 4 }]}>
              Annual balances reset each calendar year.
            </Text>
          </View>
          <View style={styles.headerRight}>
            <Text style={styles.yearLabel}>{summary.yearLabel}</Text>
            <MaterialIcons
              name={balancesOpen ? "expand-less" : "expand-more"}
              size={22}
              color="#3d4945"
            />
          </View>
        </TouchableOpacity>
        {balancesOpen ? (
          <>
            <View style={{ gap: 12 }}>
              {types.map((type: any) => (
                <View key={type.key} style={styles.typeBox}>
                  <View style={styles.typeTopRow}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.typeName}>
                        {type.name}
                        {type.code ? <Text style={styles.typeCode}> ({type.code})</Text> : null}
                      </Text>
                      <Text style={styles.typeEntitlement}>{type.entitlementLabel}</Text>
                    </View>
                    {[QUOTA_PERIODS.FINANCIAL_YEAR, QUOTA_PERIODS.CALENDAR_YEAR].includes(
                      type.quotaPeriod,
                    ) ? (
                      <Text style={styles.typeAvailable}>{type.available} left</Text>
                    ) : (
                      <View style={styles.typePeriodPill}>
                        <Text style={styles.typePeriodPillText}>
                          {type.quotaPeriod === QUOTA_PERIODS.UNLIMITED ? "Approval" : "Per event"}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={styles.typeStatsRow}>
                    <Text style={styles.statText}>
                      Used: <Text style={styles.statStrong}>{type.used}</Text>
                    </Text>
                    {type.pending > 0 ? (
                      <Text style={styles.statText}>
                        Pending:{" "}
                        <Text style={[styles.statStrong, { color: "#b45309" }]}>
                          {type.pending}
                        </Text>
                      </Text>
                    ) : null}
                    {type.quarterlyQuota != null ? (
                      <Text style={styles.statText}>
                        Quarter cap:{" "}
                        <Text style={styles.statStrong}>{type.quarterlyQuota}</Text>
                      </Text>
                    ) : null}
                    {type.minServiceDays != null ? (
                      <Text
                        style={[
                          styles.statText,
                          { color: type.eligible ? "#047857" : "#e11d48" },
                        ]}
                      >
                        {type.eligible
                          ? "Service requirement met"
                          : `${type.minServiceDays}-day service required`}
                      </Text>
                    ) : null}
                  </View>

                  {Array.isArray(type.quarters) && type.quarters.length > 0 ? (
                    <View style={styles.typeQuartersRow}>
                      {type.quarters.map((quarter: any) => (
                        <View key={quarter.quarter} style={styles.typeQuarterBox}>
                          <Text style={styles.typeQuarterLabel}>
                            {String(quarter.label).toUpperCase()}
                          </Text>
                          <Text style={styles.typeQuarterValue}>
                            {quarter.used}
                            {quarter.quota != null ? `/${quarter.quota}` : ""}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
            <Text style={styles.noteText}>
              Maternity extensions are applied separately as Unpaid Leave (LWP). Compensatory
              leave expires 90 days after the worked date.
            </Text>
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.1)",
    backgroundColor: "#ffffff",
    padding: 14,
    shadowColor: "#191c1d",
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  topLabel: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "900",
    letterSpacing: 1.1,
    color: "#3d4945",
  },
  topValue: {
    fontSize: 20,
    lineHeight: 20,
    fontWeight: "700",
    letterSpacing: -0.4,
    color: "#191c1d",
    marginTop: 6,
  },
  pendingNote: { fontSize: 11, lineHeight: 15, color: "#b45309", marginTop: 4 },
  topSub: { fontSize: 11, lineHeight: 15, color: "#3d4945", marginTop: 4 },
  topIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.1)",
    backgroundColor: "#ffffff",
    padding: 16,
    shadowColor: "#191c1d",
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  cardHeaderRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 16,
  },
  balanceHeaderRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 16,
  },
  cardTitle: { fontSize: 18, lineHeight: 24, fontWeight: "700", color: "#191c1d" },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 4 },
  yearLabel: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 1.1,
    color: "#3d4945",
  },
  quartersGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  quarterBox: {
    flexBasis: "46%",
    flexGrow: 1,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    padding: 12,
  },
  quarterTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  quarterLabel: { fontSize: 14, lineHeight: 20, fontWeight: "700", color: "#191c1d" },
  quarterMonths: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "600",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: "#3d4945",
  },
  quarterStat: {
    fontSize: 11,
    lineHeight: 15,
    color: "#3d4945",
    marginTop: 8,
  },
  statStrong: { fontWeight: "700", color: "#191c1d" },
  noteText: {
    fontSize: 11,
    lineHeight: 15,
    color: "#3d4945",
    marginTop: 12,
  },
  typeBox: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    padding: 12,
  },
  typeTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 8,
  },
  typeName: { fontSize: 14, lineHeight: 20, fontWeight: "700", color: "#191c1d" },
  typeCode: { fontWeight: "500", color: "#3d4945" },
  typeEntitlement: { fontSize: 11, lineHeight: 15, color: "#3d4945", marginTop: 2 },
  typeAvailable: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: "#006857",
  },
  typePeriodPill: {
    borderRadius: 999,
    backgroundColor: "#edeeef",
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  typePeriodPillText: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: "#3d4945",
  },
  typeStatsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 12,
    rowGap: 4,
  },
  statText: { fontSize: 11, lineHeight: 15, color: "#3d4945" },
  typeQuartersRow: {
    flexDirection: "row",
    gap: 4,
    marginTop: 12,
  },
  typeQuarterBox: {
    flex: 1,
    borderRadius: 6,
    backgroundColor: "rgba(237,238,239,0.6)",
    paddingHorizontal: 6,
    paddingVertical: 4,
    alignItems: "center",
  },
  typeQuarterLabel: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: "#3d4945",
  },
  typeQuarterValue: { fontSize: 11, lineHeight: 15, fontWeight: "600", color: "#191c1d" },
});
