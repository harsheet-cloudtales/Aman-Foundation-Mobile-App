import { LeaveBalanceOverview } from "@/components/leaves/LeaveBalanceOverview";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import { useAuth } from "@/lib/useAuth";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

/**
 * Loads the leave summary for a specific user and renders the shared balance
 * overview, ported from the web app's LeaveSummaryPanel.jsx.
 */
export function LeaveSummaryPanel({ userId }: { userId?: string | null }) {
  const { can } = useAuth();
  const canReadLeaves = can("leaves", "READ");
  const [result, setResult] = useState<{
    userId: string | null;
    summary: any | null;
    error: string;
  }>({ userId: null, summary: null, error: "" });

  useEffect(() => {
    if (!userId || !canReadLeaves) return;
    let cancelled = false;
    api
      .get<{ success: boolean; data?: any }>(
        `/api/leaves/summary?userId=${encodeURIComponent(userId)}`,
      )
      .then((response) => {
        if (!cancelled) {
          setResult({ userId, summary: response.data || null, error: "" });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setResult({
            userId,
            summary: null,
            error: errorMessage(err, "Unable to load leave balances"),
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [userId, canReadLeaves]);

  if (!canReadLeaves) {
    return (
      <View style={styles.messageCard}>
        <Text style={styles.messageText}>You do not have permission to view leave balances.</Text>
      </View>
    );
  }

  if (!userId) {
    return (
      <View style={styles.messageCard}>
        <Text style={styles.messageText}>
          No linked user account is available for leave balances.
        </Text>
      </View>
    );
  }

  if (result.userId !== userId) {
    return (
      <View style={styles.loadingBox}>
        <ActivityIndicator size="large" color="#006857" />
      </View>
    );
  }

  if (result.error) {
    return (
      <View style={styles.messageCard}>
        <Text style={styles.messageText}>{result.error}</Text>
      </View>
    );
  }

  if (!result.summary) {
    return (
      <View style={styles.messageCard}>
        <Text style={styles.messageText}>
          No leave balance information is available for this user.
        </Text>
      </View>
    );
  }

  return <LeaveBalanceOverview summary={result.summary} />;
}

const styles = StyleSheet.create({
  messageCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    backgroundColor: "#ffffff",
    padding: 24,
  },
  messageText: { fontSize: 14, lineHeight: 20, color: "#3d4945" },
  loadingBox: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 64,
  },
});
