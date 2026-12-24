import { Avatar } from "@/components/ui/Avatar";
import { Pagination } from "@/components/ui/Pagination";
import { Button, EmptyState, ErrorNotice, LoadingState, PageHeader, SelectField, UI } from "@/components/ui/kit";
import { useToast } from "@/context/ToastContext";
import { api } from "@/lib/api";
import { exportRowsToXlsx } from "@/lib/education/export";
import { errorMessage } from "@/lib/format";
import { formatDisplayDate } from "@/lib/time";
import { usePagination } from "@/lib/usePagination";
import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";

interface Fellow {
  id: string; name: string; avatar?: string | null; email?: string | null; phone?: string | null;
  address?: string | null; district?: string | null; schools?: { name?: string | null }[];
  studentCount?: number | null; ldjcCount?: number | null; createdAt?: string | null;
}

export default function FellowsScreen() {
  const router = useRouter();
  const toast = useToast();
  const [fellows, setFellows] = useState<Fellow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [district, setDistrict] = useState("All");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try { setFellows((await api.get<{ success: boolean; data: Fellow[] }>("/api/fellows")).data || []); }
    catch (err) { setError(errorMessage(err, "Could not load fellows.")); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const addressOf = (fellow: Fellow) => (fellow.address || "").trim() || "—";
  const districts = useMemo(() => [...new Set(fellows.map((fellow) => fellow.district).filter(Boolean))] as string[], [fellows]);
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = fellows.filter((fellow) => {
      if (district !== "All" && fellow.district !== district) return false;
      if (!term) return true;
      return `${fellow.name} ${fellow.email || ""} ${addressOf(fellow)}`.toLowerCase().includes(term);
    });
    return [...list].sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  }, [fellows, search, district]);
  const pager = usePagination(filtered, 10);

  const exportList = async () => {
    const rows = filtered.map((fellow) => ({
      Name: fellow.name,
      Email: fellow.email || "",
      Phone: fellow.phone || "",
      Address: (fellow.address || "").trim(),
      District: fellow.district || "",
      "Assigned Schools": (fellow.schools || [])
        .map((school) => school.name)
        .join(", "),
      "Assigned Students": fellow.studentCount ?? 0,
      LDJC: fellow.ldjcCount ?? 0,
      "Joined Date": formatDisplayDate(fellow.createdAt, ""),
    }));
    try {
      const date = new Date().toISOString().split("T")[0];
      await exportRowsToXlsx({
        rows,
        sheetName: "Fellows",
        filename: `fellows_export_${date}.xlsx`,
      });
    } catch (err) {
      console.error("Failed to export fellows:", err);
      toast.error("Failed to export fellows. Please try again.");
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} colors={[UI.primary]} />}>
      <TouchableOpacity onPress={() => router.push("/education_management_hub" as never)} style={styles.backLink}>
        <MaterialIcons name="arrow-back" size={15} color={UI.primary} />
        <Text style={styles.backText}>BACK TO EDUCATION HUB</Text>
      </TouchableOpacity>
      <PageHeader title="Fellows" subtitle="Monitor fellows across all active educational districts near Kalgachia, Assam." />

      <View style={styles.panel}>
        <View style={styles.searchRow}>
          <MaterialIcons name="search" size={18} color={UI.muted} />
          <TextInput value={search} onChangeText={(value) => { setSearch(value); pager.setCurrentPage(1); }} placeholder="Search fellows..." placeholderTextColor="#94a3b8" style={styles.searchInput} />
        </View>
        <SelectField value={district} options={[{ label: "All Districts", value: "All" }, ...districts.map((value) => ({ label: value, value }))]} onChange={(value) => { setDistrict(value); pager.setCurrentPage(1); }} />
        <View style={styles.toolbarFooter}>
          <Text style={styles.countText}>{filtered.length} {filtered.length === 1 ? "fellow" : "fellows"}</Text>
          <Button title="Export" icon="download" compact variant="secondary" onPress={exportList} />
        </View>

        {error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}
        {loading ? <LoadingState label="Loading fellows..." /> : null}
        {!loading && !filtered.length ? <EmptyState icon="badge" title="No fellows match your search." /> : null}
        {!loading && pager.pageItems.map((fellow) => (
          <TouchableOpacity key={fellow.id} style={styles.row} activeOpacity={0.72} onPress={() => router.push(`/fellow/${fellow.id}` as never)}>
            <View style={styles.rowTop}>
              <Avatar src={fellow.avatar} name={fellow.name} size={40} backgroundColor="#d1fae5" color="#047857" />
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{fellow.name}</Text>
                {fellow.email ? <Text style={styles.email} numberOfLines={1}>{fellow.email}</Text> : null}
              </View>
            </View>
            <View style={styles.addressLine}>
              <Text style={styles.infoLabel}>ADDRESS</Text>
              <Text style={styles.address}>{addressOf(fellow)}</Text>
            </View>
            <View style={styles.actionsLine}>
              <Text style={styles.viewLink}>View Profile</Text>
            </View>
          </TouchableOpacity>
        ))}
        {filtered.length > 0 ? <Pagination currentPage={pager.currentPage} totalPages={pager.totalPages} totalItems={filtered.length} perPage={10} onPageChange={pager.setCurrentPage} /> : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background },
  content: { padding: 16, paddingBottom: 28 },
  backLink: { flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 10 },
  backText: { fontSize: 9.5, fontWeight: "800", letterSpacing: 0.7, color: UI.primary },
  panel: { backgroundColor: "#fff", borderRadius: 12, borderWidth: 1, borderColor: UI.border, padding: 12 },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 7, borderRadius: 999, backgroundColor: "#f1f5f9", paddingHorizontal: 11, marginBottom: 8 },
  searchInput: { flex: 1, height: 38, fontSize: 12.5, color: UI.text },
  toolbarFooter: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 2 },
  sortChip: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999, backgroundColor: "#f1f5f9" },
  sortChipActive: { backgroundColor: UI.primary },
  sortText: { fontSize: 10.5, fontWeight: "700", color: "#475569" },
  countText: { flex: 1, fontSize: 10.5, color: UI.muted, textAlign: "right" },
  row: { borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 12, padding: 12, marginTop: 10, backgroundColor: "#fff" },
  rowTop: { flexDirection: "row", alignItems: "center", gap: 9 },
  name: { fontSize: 14.5, fontWeight: "800", color: UI.text },
  email: { fontSize: 11.5, color: UI.muted, marginTop: 2 },
  viewLink: { fontSize: 12, fontWeight: "700", color: UI.primary },
  addressLine: { marginTop: 9 },
  infoLabel: { fontSize: 8.5, fontWeight: "700", letterSpacing: 0.4, color: UI.muted, textTransform: "uppercase" },
  address: { fontSize: 12, color: "#334155", marginTop: 2, lineHeight: 17 },
  actionsLine: { alignItems: "flex-end", borderTopWidth: 1, borderTopColor: "#e2e8f0", marginTop: 10, paddingTop: 9 },
});
