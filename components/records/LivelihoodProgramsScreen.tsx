import { Badge, Card, EmptyState, ErrorNotice, LoadingState, PageHeader, UI, statusTone } from "@/components/ui/kit";
import { errorMessage } from "@/lib/format";
import { recordsApi } from "@/lib/services/records";
import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

interface Program {
  id: string;
  name: string;
  category?: string | null;
  description?: string | null;
  status?: string | null;
  totalTarget?: number | null;
  _count?: { assignments?: number };
  components?: unknown[];
}

export default function LivelihoodProgramsScreen({ category, title, subtitle }: { category?: string; title: string; subtitle: string }) {
  const router = useRouter();
  const [programs, setPrograms] = useState<Program[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const endpoint = `/api/livelihood/programs${category ? `?category=${category}` : ""}`;
      const response = await recordsApi.list<Program>(endpoint);
      // This endpoint wraps its list in data.programs; tolerate both shapes.
      const payload = response.data as unknown;
      const list = Array.isArray(payload) ? payload : ((payload as { programs?: Program[] })?.programs || []);
      setPrograms(list as Program[]);
    } catch (err) {
      setError(errorMessage(err, "Could not load livelihood programs."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [category]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return programs.filter((program) => !query || `${program.name} ${program.category || ""} ${program.description || ""}`.toLowerCase().includes(query));
  }, [programs, search]);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} colors={[UI.primary]} />}
    >
      <PageHeader title={title} subtitle={subtitle} />
      <View style={styles.searchRow}>
        <MaterialIcons name="search" size={20} color={UI.muted} />
        <TextInput value={search} onChangeText={setSearch} placeholder="Search programs" placeholderTextColor="#94a3b8" style={styles.searchInput} />
      </View>
      {error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}
      {loading ? <LoadingState label="Loading programs..." /> : null}
      {!loading && !error && filtered.length === 0 ? <EmptyState icon="agriculture" title="No programs found" message="Livelihood programs assigned to you will appear here." /> : null}
      {!loading && filtered.map((program) => (
        <Card key={program.id} onPress={() => router.push(`/program/${program.id}` as never)}>
          <View style={styles.cardTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>{program.name}</Text>
              {program.description ? <Text style={styles.subtitle} numberOfLines={2}>{program.description}</Text> : null}
            </View>
            {program.status ? <Badge label={program.status} tone={statusTone(program.status)} /> : null}
          </View>
          <View style={styles.metaRow}>
            {program.category ? <Text style={styles.metaText}>{program.category.replace("_", " ")}</Text> : null}
            {program.totalTarget !== null && program.totalTarget !== undefined ? <Text style={styles.metaText}>{program.totalTarget} target</Text> : null}
            {program._count?.assignments !== undefined ? <Text style={styles.metaText}>{program._count.assignments} participant(s)</Text> : null}
            {program.components?.length ? <Text style={styles.metaText}>{program.components.length} component(s)</Text> : null}
          </View>
        </Card>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background },
  content: { padding: 16, paddingBottom: 28 },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#fff", borderWidth: 1, borderColor: UI.border, borderRadius: 10, paddingHorizontal: 12, marginBottom: 12 },
  searchInput: { flex: 1, height: 44, fontSize: 14, color: UI.text },
  cardTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 10 },
  cardTitle: { fontSize: 16, fontWeight: "700", color: UI.text },
  subtitle: { fontSize: 13, color: UI.muted, marginTop: 4, lineHeight: 18 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 10 },
  metaText: { fontSize: 12, color: UI.muted },
});
