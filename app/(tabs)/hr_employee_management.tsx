import { Avatar } from "@/components/ui/Avatar";
import { Pagination } from "@/components/ui/Pagination";
import {
  EmptyState,
  ErrorNotice,
  LoadingState,
  PageHeader,
  UI,
} from "@/components/ui/kit";
import { WebSelectField } from "@/components/ui/FormFields";
import { employeesApi, type EmployeeListUser } from "@/lib/services/employees";
import { errorMessage } from "@/lib/format";
import { formatRoleLabel } from "@/lib/roles";
import { useAuth } from "@/lib/useAuth";
import { usePagination } from "@/lib/usePagination";
import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

type SortKey = "created" | "name" | "email" | "department" | "role" | "manager";
type SortDir = "asc" | "desc";
type SortValue = `${SortKey}-${SortDir}`;

const SORT_OPTIONS: { value: SortValue; label: string }[] = [
  { value: "created-desc", label: "Newest employees" },
  { value: "created-asc", label: "Oldest employees" },
  { value: "name-asc", label: "Name (A–Z)" },
  { value: "name-desc", label: "Name (Z–A)" },
  { value: "email-asc", label: "Email (A–Z)" },
  { value: "email-desc", label: "Email (Z–A)" },
  { value: "department-asc", label: "Department (A–Z)" },
  { value: "department-desc", label: "Department (Z–A)" },
  { value: "role-asc", label: "Role (A–Z)" },
  { value: "role-desc", label: "Role (Z–A)" },
  { value: "manager-asc", label: "Reports To (A–Z)" },
  { value: "manager-desc", label: "Reports To (Z–A)" },
];

function timeOf(value?: string | null): number | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
}

function textOf(value?: string | null): string {
  return String(value ?? "");
}

/**
 * Staff & Employee Directory, ported from aman_foundation/src/app/hr/page.js.
 * ADMIN accounts are managed in Admin & Access and intentionally excluded.
 */
export default function HrEmployeeManagementScreen() {
  const router = useRouter();
  const { can } = useAuth();

  const [users, setUsers] = useState<EmployeeListUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortValue>("created-desc");
  const loadedOnce = useRef(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const response = await employeesApi.list();
      setUsers(response.data || []);
      loadedOnce.current = true;
    } catch (err) {
      setError(errorMessage(err, "Could not load employees."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(loadedOnce.current);
    }, [load]),
  );

  const filteredEmployees = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return users.filter((person) => {
      // Admin accounts live in Admin & Access, not the HR directory.
      if (person.role?.name === "ADMIN") return false;
      if (!needle) return true;
      return [
        person.name,
        person.email,
        person.employeeId,
        person.role?.name,
        formatRoleLabel(person.role),
      ]
        .map((value) => textOf(value).toLowerCase())
        .some((value) => value.includes(needle));
    });
  }, [users, search]);

  const sortedEmployees = useMemo(() => {
    const [key, dir] = sort.split("-") as [SortKey, SortDir];
    const list = [...filteredEmployees];
    const byName = (a: EmployeeListUser, b: EmployeeListUser) =>
      textOf(a.name || a.username).localeCompare(textOf(b.name || b.username), undefined, {
        sensitivity: "base",
      });
    const byText = (
      getter: (person: EmployeeListUser) => string | null | undefined,
    ) => (a: EmployeeListUser, b: EmployeeListUser) =>
      textOf(getter(a)).localeCompare(textOf(getter(b)), undefined, {
        sensitivity: "base",
      });

    switch (key) {
      case "name":
        return list.sort((a, b) => (dir === "asc" ? byName(a, b) : byName(b, a)));
      case "email":
        return list.sort((a, b) => {
          const compare = byText((person) => person.email);
          return dir === "asc" ? compare(a, b) : compare(b, a);
        });
      case "department":
        return list.sort((a, b) => {
          const compare = byText((person) => person.department || "Unassigned");
          return dir === "asc" ? compare(a, b) : compare(b, a);
        });
      case "role":
        return list.sort((a, b) => {
          const compare = byText((person) => formatRoleLabel(person.role));
          return dir === "asc" ? compare(a, b) : compare(b, a);
        });
      case "manager":
        return list.sort((a, b) => {
          const compare = byText((person) => person.manager?.name);
          return dir === "asc" ? compare(a, b) : compare(b, a);
        });
      case "created":
      default:
        return list.sort((a, b) => {
          const aTime = timeOf(a.createdAt) ?? 0;
          const bTime = timeOf(b.createdAt) ?? 0;
          return dir === "asc" ? aTime - bTime : bTime - aTime;
        });
    }
  }, [filteredEmployees, sort]);

  const pager = usePagination(sortedEmployees, 10);

  const handleRowPress = (person: EmployeeListUser) => {
    if (person.fellow?.id && can("education-fellows")) {
      router.push(`/fellow/${person.fellow.id}` as never);
      return;
    }
    router.push(`/employee/${person.id}` as never);
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void load(true);
          }}
          colors={[UI.primary]}
        />
      }
    >
      <PageHeader
        title="Human Resources & Personnel"
        subtitle="Administration Module · Staff & Employee Directory"
      />

      <View style={styles.panel}>
        <View style={styles.panelHeader}>
          <Text style={styles.panelTitle}>Staff & Employee Directory</Text>
          <View style={styles.countPill}>
            <Text style={styles.countPillText}>
              {filteredEmployees.length} employee{filteredEmployees.length === 1 ? "" : "s"}
            </Text>
          </View>
        </View>

        <View style={styles.filterCard}>
          <View style={styles.searchRow}>
            <MaterialIcons name="search" size={20} color={UI.muted} />
            <TextInput
              value={search}
              onChangeText={(value) => {
                setSearch(value);
                pager.setCurrentPage(1);
              }}
              placeholder="Search name, role, email, ID..."
              placeholderTextColor="#94a3b8"
              style={styles.searchInput}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
            />
            {search ? (
              <TouchableOpacity
                onPress={() => {
                  setSearch("");
                  pager.setCurrentPage(1);
                }}
                hitSlop={8}
                accessibilityLabel="Clear search"
              >
                <MaterialIcons name="close" size={18} color={UI.muted} />
              </TouchableOpacity>
            ) : null}
          </View>

          <WebSelectField
            compact
            label="Sort by"
            value={sort}
            options={SORT_OPTIONS}
            onChange={(value) => {
              setSort(value as SortValue);
              pager.setCurrentPage(1);
            }}
            searchable={false}
            containerStyle={{ marginBottom: 0 }}
          />
        </View>

        {error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}
        {loading && !users.length ? <LoadingState label="Loading employees..." /> : null}

        {!loading && !error && !filteredEmployees.length ? (
          <EmptyState icon="group" title="No employees found" message="Try another search." />
        ) : null}

        {!loading &&
          pager.pageItems.map((person) => {
            const name = person.name || person.username || "Unnamed employee";
            const roleLabel = formatRoleLabel(person.role);
            const inactive = person.status === "INACTIVE";
            return (
              <TouchableOpacity
                key={person.id}
                activeOpacity={0.74}
                onPress={() => handleRowPress(person)}
                style={styles.card}
              >
                <View style={styles.cardTop}>
                  <Avatar
                    src={person.avatar}
                    name={name}
                    size={42}
                    backgroundColor="#d1fae5"
                    color="#006857"
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.name}>{name}</Text>
                    <View style={styles.nameMetaRow}>
                      {person.employeeId ? (
                        <Text style={styles.employeeId}>{person.employeeId}</Text>
                      ) : null}
                      {inactive ? (
                        <View style={styles.inactivePill}>
                          <Text style={styles.inactivePillText}>Inactive</Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                  <MaterialIcons name="chevron-right" size={20} color="#94a3b8" />
                </View>

                <View style={styles.detailList}>
                  <DetailRow label="Email" value={person.email} />
                  <DetailRow label="Department" value={person.department || "Unassigned"} />
                  <DetailRow label="Role" value={roleLabel} />
                  <DetailRow label="Reports To" value={person.manager?.name || "—"} last />
                </View>
              </TouchableOpacity>
            );
          })}

        {filteredEmployees.length > 0 ? (
          <Pagination
            currentPage={pager.currentPage}
            totalPages={pager.totalPages}
            totalItems={filteredEmployees.length}
            perPage={10}
            onPageChange={pager.setCurrentPage}
          />
        ) : null}
      </View>
    </ScrollView>
  );
}

function DetailRow({
  label,
  value,
  last = false,
}: {
  label: string;
  value?: string | null;
  last?: boolean;
}) {
  return (
    <View style={[styles.detailRow, last && { borderBottomWidth: 0 }]}>
      <Text style={styles.detailLabel}>{label.toUpperCase()}</Text>
      <Text style={styles.detailValue}>{value || "—"}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background },
  content: { padding: 16, paddingBottom: 32 },
  panel: {
    backgroundColor: "#ffffff",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.18)",
    padding: 16,
    shadowColor: "#191c1d",
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  panelHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 14,
  },
  panelTitle: { fontSize: 18, lineHeight: 24, fontWeight: "700", color: "#191c1d" },
  countPill: {
    backgroundColor: "#edeeef",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  countPillText: { fontSize: 11, fontWeight: "700", color: "#3d4945" },
  filterCard: {
    backgroundColor: "#f8f9fa",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.14)",
    padding: 12,
    marginBottom: 14,
    gap: 10,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#dbe3ea",
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, height: 44, fontSize: 14, color: UI.text },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.35)",
    padding: 14,
    marginBottom: 10,
  },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  name: { fontSize: 15.5, fontWeight: "700", color: "#191c1d" },
  nameMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 3,
  },
  employeeId: { fontSize: 11, fontWeight: "600", color: "#94a3b8" },
  inactivePill: {
    backgroundColor: "rgba(244,63,94,0.1)",
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  inactivePillText: { fontSize: 10, fontWeight: "700", color: "#e11d48" },
  detailList: { marginTop: 12 },
  detailRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  detailLabel: {
    width: 88,
    fontSize: 10,
    lineHeight: 16,
    fontWeight: "700",
    letterSpacing: 0.4,
    color: "#64748b",
  },
  detailValue: { flex: 1, fontSize: 12.5, lineHeight: 17, color: "#334155" },
});
