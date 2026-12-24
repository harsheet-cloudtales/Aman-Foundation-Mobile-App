import { Button, ErrorNotice, UI } from "@/components/ui/kit";
import { WebSelectField, WebTextField } from "@/components/ui/FormFields";
import { WebModal } from "@/components/ui/WebModal";
import { Pagination } from "@/components/ui/Pagination";
import { errorMessage } from "@/lib/format";
import { CALENDAR_QUARTERS, getCalendarYearStart } from "@/lib/leavePolicy";
import { formatRoleLabel } from "@/lib/roles";
import { leavesApi, type LeaveBalancesResponse } from "@/lib/services/leaves";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

const PAGE_SIZE = 8;

export function StaffLeaveBalancesModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const currentYear = getCalendarYearStart();
  const yearOptions = [currentYear, currentYear - 1, currentYear - 2].map((year) => ({
    label: String(year),
    value: String(year),
  }));
  const quarterOptions = [
    { label: "Full year", value: "0" },
    ...CALENDAR_QUARTERS.map((quarter) => ({
      label: `${quarter.label} (${quarter.months})`,
      value: String(quarter.quarter),
    })),
  ];

  const [year, setYear] = useState(currentYear);
  const [quarter, setQuarter] = useState(0);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [balances, setBalances] = useState<LeaveBalancesResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchBalances = useCallback(async (targetYear: number) => {
    setLoading(true);
    setError("");
    try {
      const response = await leavesApi.balances(targetYear);
      setBalances(response.data || null);
    } catch (err) {
      setError(errorMessage(err, "Unable to load leave balances"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible) void fetchBalances(year);
  }, [visible, year, fetchBalances]);

  useEffect(() => {
    setPage(1);
  }, [search, year, quarter]);

  const columns = balances?.columns || [];
  const query = search.trim().toLowerCase();
  const rows = useMemo(
    () =>
      (balances?.rows || []).filter(({ user }) => {
        if (!query) return true;
        return `${user.name || ""} ${formatRoleLabel(user.role)} ${user.department || ""}`
          .toLowerCase()
          .includes(query);
      }),
    [balances, query],
  );
  const pagedRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <WebModal
      visible={visible}
      title="Staff Leave Balances"
      subtitle="Approved requests count as taken. Pending requests reduce the available balance."
      icon="groups"
      onClose={onClose}
      footer={
        <View style={styles.footer}>
          <Text style={styles.footerCount}>
            {rows.length} employee{rows.length === 1 ? "" : "s"}
          </Text>
          <Button title="Close" compact onPress={onClose} style={{ minWidth: 110 }} />
        </View>
      }
    >
      <View style={{ gap: 14 }}>
        <View style={styles.filters}>
          <View style={{ flex: 1, minWidth: 200 }}>
            <WebTextField
              label="Search"
              value={search}
              onChangeText={setSearch}
              placeholder="Search employee, role or department"
              compact
              autoCapitalize="none"
            />
          </View>
          <View style={{ width: 100 }}>
            <WebSelectField
              label="Year"
              value={String(year)}
              options={yearOptions}
              onChange={(value) => setYear(Number(value))}
              searchable={false}
              compact
            />
          </View>
          <View style={{ flex: 1, minWidth: 150 }}>
            <WebSelectField
              label="Quarter"
              value={String(quarter)}
              options={quarterOptions}
              onChange={(value) => setQuarter(Number(value))}
              searchable={false}
              compact
            />
          </View>
        </View>

        {quarter > 0 ? (
          <Text style={styles.quarterHint}>
            Showing Q{quarter} usage. “Left” is the full-year balance.
          </Text>
        ) : null}

        {error ? <ErrorNotice message={error} onRetry={() => void fetchBalances(year)} /> : null}

        {loading && !balances ? (
          <Text style={styles.loadingText}>Loading leave balances…</Text>
        ) : rows.length === 0 ? (
          <Text style={styles.emptyText}>
            {balances
              ? query
                ? "No employees match this search."
                : "No team members report to you."
              : "No leave balance data available."}
          </Text>
        ) : (
          <View style={{ gap: 10 }}>
            {pagedRows.map((row) => (
              <View key={row.user.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.employeeName}>{row.user.name}</Text>
                    <Text style={styles.employeeMeta}>{row.user.department || "—"}</Text>
                  </View>
                  <View style={styles.rolePill}>
                    <Text style={styles.rolePillText}>{formatRoleLabel(row.user.role)}</Text>
                  </View>
                </View>

                <View style={styles.typeGrid}>
                  {columns.map((column) => {
                    const type = row.types[column.key];
                    const available = type?.available;
                    const quarterData = quarter ? type?.quarters?.[quarter - 1] : null;
                    const used = quarterData ? quarterData.used : type?.used || 0;
                    const pending = quarterData ? quarterData.pending : type?.pending || 0;
                    return (
                      <View key={column.key} style={styles.typeBox}>
                        <Text style={styles.typeTitle}>{column.name}</Text>
                        {available == null ? (
                          <Text style={styles.typeMuted}>{used ? `${used} taken` : "—"}</Text>
                        ) : (
                          <>
                            <Text style={styles.typeAvailable}>{available} left</Text>
                            <Text style={styles.typeMuted}>
                              {used} taken{pending > 0 ? ` · ${pending} pending` : ""}
                            </Text>
                          </>
                        )}
                        {Array.isArray(type?.quarters) && type.quarters.length > 0 ? (
                          <View style={styles.quarterChips}>
                            {type.quarters.map((item) => (
                              <View
                                key={item.quarter}
                                style={[
                                  styles.quarterChip,
                                  quarter === item.quarter && styles.quarterChipActive,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.quarterChipText,
                                    quarter === item.quarter && styles.quarterChipTextActive,
                                  ]}
                                >
                                  {item.label} {item.used}
                                  {item.quota != null ? `/${item.quota}` : ""}
                                </Text>
                              </View>
                            ))}
                          </View>
                        ) : null}
                      </View>
                    );
                  })}

                  <View style={styles.typeBox}>
                    <Text style={styles.typeTitle}>Comp Off</Text>
                    <Text style={styles.typeAvailable}>{row.compOff.available} available</Text>
                    {row.compOff.used > 0 ? (
                      <Text style={styles.typeMuted}>{row.compOff.used} used</Text>
                    ) : null}
                  </View>
                  <View style={styles.typeBox}>
                    <Text style={styles.typeTitle}>Paid Leave Available</Text>
                    <Text style={styles.typeAvailable}>{row.totals.paidAvailable} left</Text>
                    <Text style={styles.typeMuted}>{row.totals.paidUsed} taken</Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        )}

        <Pagination
          currentPage={page}
          totalItems={rows.length}
          perPage={PAGE_SIZE}
          onPageChange={setPage}
        />
      </View>
    </WebModal>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  footerCount: { fontSize: 12, fontWeight: "700", color: UI.muted },
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "flex-start" },
  quarterHint: { fontSize: 11.5, color: UI.muted },
  loadingText: { textAlign: "center", fontSize: 13, color: UI.muted, paddingVertical: 24 },
  emptyText: { textAlign: "center", fontSize: 13, color: UI.muted, paddingVertical: 24 },
  card: { borderWidth: 1, borderColor: "rgba(188,202,196,0.25)", borderRadius: 14, padding: 12, gap: 10 },
  cardHeader: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  employeeName: { fontSize: 14, fontWeight: "800", color: UI.text },
  employeeMeta: { fontSize: 11.5, color: UI.muted, marginTop: 2 },
  rolePill: { backgroundColor: "#f1f5f9", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  rolePillText: { fontSize: 10.5, fontWeight: "700", color: "#475569" },
  typeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  typeBox: { flex: 1, minWidth: 135, borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 10, padding: 9 },
  typeTitle: { fontSize: 10, fontWeight: "800", color: UI.muted, textTransform: "uppercase", marginBottom: 4 },
  typeAvailable: { fontSize: 13, fontWeight: "800", color: UI.text },
  typeMuted: { fontSize: 11, color: UI.muted, marginTop: 2 },
  quarterChips: { flexDirection: "row", flexWrap: "wrap", gap: 4, marginTop: 6 },
  quarterChip: { backgroundColor: "#f1f5f9", borderRadius: 5, paddingHorizontal: 5, paddingVertical: 2 },
  quarterChipActive: { backgroundColor: "rgba(0,104,87,0.1)" },
  quarterChipText: { fontSize: 9.5, fontWeight: "700", color: "#475569" },
  quarterChipTextActive: { color: UI.primary },
});
