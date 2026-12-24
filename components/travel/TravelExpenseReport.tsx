import { FilePreviewLink } from "@/components/ui/FilePreviewLink";
import { formatInrCurrency } from "@/lib/format";
import type { TravelRequest } from "@/lib/services/travel";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

/**
 * Actual Expense Report shown on COMPLETED rows. The self-service page shows
 * total, lines and receipts; Travel Management additionally shows the expected
 * amount and notes, matching the two web pages.
 */
export function TravelExpenseReport({
  request,
  variant,
}: {
  request: TravelRequest;
  variant: "mine" | "manage";
}) {
  const expense = request.expenses?.[0];
  if (!expense) return null;

  const details = Array.isArray(expense.expenseDetails) ? expense.expenseDetails : [];
  const receipts = Array.isArray(expense.receiptFiles) ? expense.receiptFiles : [];

  return (
    <View style={styles.report}>
      <Text style={styles.heading}>ACTUAL EXPENSE REPORT</Text>

      {variant === "manage" ? (
        <View style={styles.metrics}>
          <View style={styles.metric}>
            <Text style={styles.metricValue}>
              {formatInrCurrency(expense.actualExpense)}
            </Text>
            <Text style={styles.metricLabel}>Total Actual Expense</Text>
          </View>
          <View style={styles.metric}>
            <Text style={styles.metricValue}>
              {formatInrCurrency(request.expectedExpenses, "N/A")}
            </Text>
            <Text style={styles.metricLabel}>Expected Expense</Text>
          </View>
        </View>
      ) : (
        <Text style={styles.selfTotal}>
          Total: {formatInrCurrency(expense.actualExpense)}
        </Text>
      )}

      {details.length > 0 ? (
        <View style={styles.lines}>
          {details.map((detail, index) => {
            const amount = parseFloat(String(detail.amount));
            return (
              <View key={`${index}-${detail.category}`} style={styles.line}>
                <Text style={styles.lineText}>
                  {detail.category} - {detail.description || ""}
                </Text>
                <Text style={styles.lineAmount}>
                  {formatInrCurrency(Number.isFinite(amount) ? amount : 0)}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}

      {receipts.length > 0 ? (
        <View style={styles.receipts}>
          {receipts.map((file, index) => (
            <FilePreviewLink
              key={`${index}-${file}`}
              href={file}
              label={`Receipt ${index + 1}`}
            />
          ))}
        </View>
      ) : null}

      {variant === "manage" && expense.notes ? (
        <Text style={styles.notes}>Notes: {expense.notes}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  report: {
    backgroundColor: "#f8fafc",
    borderRadius: 8,
    padding: 14,
    marginTop: 12,
  },
  heading: {
    fontSize: 11,
    fontWeight: "800",
    color: "#475569",
    letterSpacing: 0.4,
    marginBottom: 8,
    textTransform: "uppercase",
  },
  metrics: { flexDirection: "row", gap: 16 },
  metric: { flex: 1 },
  metricValue: { fontSize: 20, fontWeight: "800", color: "#191c1d" },
  metricLabel: { fontSize: 11, color: "#64748b", marginTop: 2 },
  selfTotal: { fontSize: 17, fontWeight: "800", color: "#191c1d" },
  lines: { marginTop: 8, gap: 4 },
  line: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  lineText: { flex: 1, fontSize: 13, color: "#475569", lineHeight: 18 },
  lineAmount: { fontSize: 13, fontWeight: "700", color: "#475569" },
  receipts: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  notes: { fontSize: 12, color: "#64748b", marginTop: 8, lineHeight: 17 },
});
