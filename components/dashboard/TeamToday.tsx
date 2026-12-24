import { Avatar } from "@/components/ui/Avatar";
import { Pagination } from "@/components/ui/Pagination";
import { EmptyState, ErrorNotice, LoadingState, UI } from "@/components/ui/kit";
import { api } from "@/lib/api";
import { usePagination } from "@/lib/usePagination";
import { formatRoleLabel } from "@/lib/roles";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";

interface TeamRole { name?: string | null; displayName?: string | null }
interface TeamPerson { id: string; name?: string | null; avatar?: string | null; role?: TeamRole | null; department?: string | null; dateKey?: string; daysUntil?: number }
interface LeaveItem { id: string; user?: { name?: string | null; avatar?: string | null; role?: TeamRole | null } | null; leaveTypes?: string[] | null }
interface TeamTodayData { date?: string; birthdays?: TeamPerson[]; upcomingBirthdays?: TeamPerson[]; upcomingBirthdayDays?: number; onLeave?: LeaveItem[] }

const FILTERS = [
  { key: "all", label: "All" },
  { key: "birthdays", label: "Birthdays" },
  { key: "upcoming", label: "Upcoming" },
  { key: "leave", label: "On Leave" },
];

function birthdayDate(dateKey?: string) {
  if (!dateKey) return "";
  const date = new Date(`${dateKey}T12:00:00+05:30`);
  return Number.isNaN(date.getTime()) ? dateKey : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
}

function fullDate(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function PersonRow({ name, avatar, subtitle, trailing, trailingSub, tone = "teal" }: { name?: string | null; avatar?: string | null; subtitle?: string; trailing?: string; trailingSub?: string; tone?: "teal" | "amber" }) {
  const bg = tone === "amber" ? "#fef3c7" : "#ccfbf1";
  const fg = tone === "amber" ? "#b45309" : "#0f766e";
  return (
    <View style={styles.personRow}>
      <Avatar src={avatar} name={name} size={36} backgroundColor={bg} color={fg} />
      <View style={{ flex: 1 }}>
        <Text style={styles.personName} numberOfLines={1}>{name || "Employee"}</Text>
        {subtitle ? <Text style={styles.personSub} numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      {trailing ? <View style={{ alignItems: "flex-end" }}><Text style={styles.trailing}>{trailing}</Text>{trailingSub ? <Text style={styles.trailingSub}>{trailingSub}</Text> : null}</View> : null}
    </View>
  );
}

function ListSearch({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <View style={styles.searchBox}>
      <MaterialIcons name="search" size={17} color={UI.muted} />
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor="#94a3b8" style={styles.searchInput} />
    </View>
  );
}

export function TeamToday() {
  const [data, setData] = useState<TeamTodayData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");
  const [birthdaySearch, setBirthdaySearch] = useState("");
  const [leaveSearch, setLeaveSearch] = useState("");

  const load = async () => {
    setLoading(true); setError(null);
    try {
      const response = await api.get<{ success: boolean; data: TeamTodayData }>("/api/dashboard/team-today");
      if (response.success) setData(response.data);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not load team updates."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const birthdayTerm = birthdaySearch.trim().toLowerCase();
  const matchesBirthday = (person: TeamPerson) => !birthdayTerm || `${person.name || ""} ${person.department || ""} ${formatRoleLabel(person.role)}`.toLowerCase().includes(birthdayTerm);
  const birthdays = (data?.birthdays || []).filter(matchesBirthday);
  const upcoming = useMemo(() => (data?.upcomingBirthdays || []).filter((person) => !birthdayTerm || `${person.name || ""} ${person.department || ""} ${formatRoleLabel(person.role)}`.toLowerCase().includes(birthdayTerm)), [data?.upcomingBirthdays, birthdayTerm]);
  const onLeave = useMemo(() => {
    const term = leaveSearch.trim().toLowerCase();
    return (data?.onLeave || []).filter((leave) => !term || `${leave.user?.name || ""} ${(leave.leaveTypes || []).join(" ")}`.toLowerCase().includes(term));
  }, [data?.onLeave, leaveSearch]);
  const upcomingPager = usePagination(upcoming, 5);
  const leavePager = usePagination(onLeave, 5);
  const showBirthdays = filter !== "leave";
  const showToday = filter === "all" || filter === "birthdays";
  const showUpcoming = filter === "all" || filter === "upcoming";
  const showLeave = filter === "all" || filter === "leave";

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionTitle}>Today at Aman Foundation</Text>
          <Text style={styles.date}>{fullDate(data?.date)}</Text>
        </View>
      </View>

      <View style={styles.filterRow}>
        {FILTERS.map((item) => (
          <TouchableOpacity key={item.key} onPress={() => setFilter(item.key)} style={[styles.filterChip, filter === item.key && styles.filterChipActive]}>
            <Text style={[styles.filterText, filter === item.key && { color: "#fff" }]}>{item.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}
      {loading && !data ? <LoadingState label="Loading team updates..." /> : null}

      {data && showBirthdays ? (
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={[styles.headIcon, { backgroundColor: "#fef3c7" }]}><MaterialIcons name="cake" size={19} color="#d97706" /></View>
            <Text style={styles.cardTitle}>Birthdays</Text>
            <Text style={styles.countText}>{birthdays.length} today · {upcoming.length} upcoming</Text>
          </View>
          <ListSearch value={birthdaySearch} onChange={(value) => { setBirthdaySearch(value); upcomingPager.setCurrentPage(1); }} placeholder="Search birthdays..." />
          {birthdaySearch ? <TouchableOpacity onPress={() => setBirthdaySearch("")} style={styles.clearSearch}><Text style={styles.clearSearchText}>Clear search</Text></TouchableOpacity> : null}
          {showToday ? (
            <>
              <Text style={styles.miniLabel}>TODAY · {birthdays.length}</Text>
              {!birthdays.length ? <Text style={styles.empty}>No birthdays today.</Text> : birthdays.map((person) => (
                <PersonRow key={person.id} name={person.name} avatar={person.avatar} subtitle={`${formatRoleLabel(person.role)}${person.department ? ` · ${person.department}` : ""}`} tone="amber" />
              ))}
            </>
          ) : null}
          {showToday && showUpcoming ? <View style={styles.divider} /> : null}
          {showUpcoming ? (
            <>
              <Text style={styles.miniLabel}>UPCOMING · NEXT {data.upcomingBirthdayDays ?? 30} DAYS · {upcoming.length}</Text>
              {!upcoming.length ? <Text style={styles.empty}>{birthdaySearch ? "No one matches your search." : "No upcoming birthdays."}</Text> : null}
              {upcomingPager.pageItems.map((person) => (
                <PersonRow key={person.id} name={person.name} avatar={person.avatar} subtitle={`${formatRoleLabel(person.role)}${person.department ? ` · ${person.department}` : ""}`} trailing={birthdayDate(person.dateKey)} trailingSub={person.daysUntil === 1 ? "Tomorrow" : `in ${person.daysUntil ?? 0} days`} />
              ))}
              <Pagination currentPage={upcomingPager.currentPage} totalPages={upcomingPager.totalPages} totalItems={upcoming.length} perPage={5} onPageChange={upcomingPager.setCurrentPage} compact />
            </>
          ) : null}
        </View>
      ) : null}

      {data && showLeave ? (
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={[styles.headIcon, { backgroundColor: "#ccfbf1" }]}><MaterialIcons name="beach-access" size={19} color="#0f766e" /></View>
            <Text style={styles.cardTitle}>On Leave Today</Text>
            <Text style={styles.countText}>{onLeave.length}</Text>
          </View>
          <ListSearch value={leaveSearch} onChange={setLeaveSearch} placeholder="Search people on leave..." />
          {!onLeave.length ? <Text style={styles.empty}>{leaveSearch ? "No one matches your search." : "No one is on leave today."}</Text> : null}
          {leavePager.pageItems.map((leave) => (
            <PersonRow key={leave.id} name={leave.user?.name} avatar={leave.user?.avatar} subtitle={`${formatRoleLabel(leave.user?.role)}${leave.leaveTypes?.length ? ` · ${leave.leaveTypes.join(", ")}` : ""}`} />
          ))}
          <Pagination currentPage={leavePager.currentPage} totalPages={leavePager.totalPages} totalItems={onLeave.length} perPage={5} onPageChange={leavePager.setCurrentPage} compact />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 18 },
  headerRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 8 },
  sectionTitle: { fontSize: 19, fontWeight: "800", color: UI.text, letterSpacing: -0.2 },
  date: { fontSize: 11.5, color: UI.muted, marginTop: 2 },
  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginBottom: 10 },
  filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: "#fff", borderWidth: 1, borderColor: UI.border },
  filterChipActive: { backgroundColor: UI.primary, borderColor: UI.primary },
  filterText: { fontSize: 11.5, fontWeight: "700", color: "#475569" },
  card: { backgroundColor: "#fff", borderRadius: 12, borderWidth: 1, borderColor: UI.border, padding: 14, marginBottom: 12 },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 },
  headIcon: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  cardTitle: { flex: 1, fontSize: 15, fontWeight: "800", color: UI.text },
  countText: { fontSize: 10.5, fontWeight: "700", color: UI.muted },
  miniLabel: { fontSize: 10, fontWeight: "800", letterSpacing: 0.7, color: UI.muted, marginTop: 4, marginBottom: 4 },
  personRow: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 7 },
  personName: { fontSize: 13.5, fontWeight: "700", color: UI.text },
  personSub: { fontSize: 11.5, color: UI.muted, marginTop: 1 },
  trailing: { fontSize: 11.5, fontWeight: "700", color: UI.text },
  trailingSub: { fontSize: 10.5, color: UI.muted, marginTop: 1 },
  divider: { height: 1, backgroundColor: "#eef2f6", marginVertical: 10 },
  empty: { fontSize: 12.5, color: UI.muted, paddingVertical: 12 },
  searchBox: { flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 8, paddingHorizontal: 8, height: 32, marginBottom: 6 },
  searchInput: { flex: 1, fontSize: 11.5, color: UI.text, paddingVertical: 0 },
  clearSearch: { alignSelf: "flex-start", marginBottom: 4 },
  clearSearchText: { fontSize: 10.5, fontWeight: "700", color: UI.primary },
});
